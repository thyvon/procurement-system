<?php

use App\Models\User;
use Illuminate\Testing\TestResponse;
use Modules\Invoices\Models\Invoice;
use Modules\Invoices\Models\InvoicePayment;
use Modules\Organization\Models\Entity;
use Modules\Payments\Models\CashClearance;
use Modules\Payments\Models\CashRequest;
use Spatie\Permission\Models\Role;

beforeEach(function () {
    foreach (['admin', 'staff'] as $role) {
        Role::findOrCreate($role, 'sanctum');
    }

    $this->entity = Entity::create(['code' => 'ENT-PAY', 'name' => 'Entity PAY', 'timezone' => 'UTC', 'locale' => 'en']);

    $this->admin = User::factory()->create(['entity_id' => $this->entity->getKey()]);
    $this->admin->assignRole('admin');
});

function invoicePaymentInvoicePayload(array $overrides = []): array
{
    return array_replace_recursive([
        'type' => Invoice::TYPE_DIRECT_PURCHASE,
        'invoice_number' => 'SUP-INV-3001',
        'supplier_name' => 'Acme Trading',
        'supplier_phone' => '012345678',
        'supplier_address' => 'No. 12, Street 271, Phnom Penh',
        'transaction_type' => Invoice::TRANSACTION_TYPE_CREDIT,
        'payment_term' => Invoice::PAYMENT_TERM_CREDIT_1M,
        'invoice_date' => '2026-10-01',
        'due_date' => '2026-10-31',
        'lines' => [
            [
                'description' => 'A4 Paper',
                'uom' => 'box',
                'campus' => 'CCV',
                'division' => 'ADM',
                'department' => 'FIN',
                'location' => 'Warehouse A',
                'purpose' => 'Office supplies',
                'qty' => 10,
                'unit_price' => 3.5,
            ],
        ],
    ], $overrides);
}

function storeInvoicePaymentInvoice(array $overrides = [], ?User $user = null): TestResponse
{
    $user ??= test()->admin;

    return test()->actingAs($user, 'sanctum')
        ->postJson('/api/v1/direct-purchase-invoices', invoicePaymentInvoicePayload($overrides));
}

/**
 * A recorded Deposit invoice: single line of 35.00 USD, unpaid until
 * finance records payments against it.
 */
function recordedDepositInvoice(array $overrides = []): Invoice
{
    $id = storeInvoicePaymentInvoice(array_merge([
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
    ], $overrides))
        ->assertStatus(201)
        ->json('data.id');

    test()->actingAs(test()->admin, 'sanctum')
        ->patchJson("/api/v1/direct-purchase-invoices/{$id}/status", ['status' => Invoice::STATUS_RECORDED])
        ->assertOk();

    return Invoice::query()->findOrFail($id);
}

function postInvoicePayment(Invoice $invoice, array $overrides = [], ?User $user = null): TestResponse
{
    $user ??= test()->admin;

    return test()->actingAs($user, 'sanctum')
        ->postJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}/payments", array_replace_recursive([
            'amount' => 20,
            'currency' => 'USD',
            'paid_at' => '2026-10-05',
            'method' => 'bank_transfer',
            'reference' => 'TRF-001',
            // The cash link is locked to the invoice head.
            'transaction_type' => $invoice->transaction_type,
            'cash_request_id' => $invoice->cash_request_id,
        ], $overrides));
}

it('requires authentication', function () {
    $invoice = Invoice::factory()->recorded()->create([
        'entity_id' => $this->entity->getKey(),
        'created_by' => $this->admin->getKey(),
    ]);

    $payment = InvoicePayment::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'invoice_id' => $invoice->getKey(),
    ]);

    $this->postJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}/payments", [])
        ->assertStatus(401);

    $this->postJson("/api/v1/pro-purchase-invoices/{$invoice->getKey()}/payments", [])
        ->assertStatus(401);

    $this->deleteJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}/payments/{$payment->getKey()}")
        ->assertStatus(401);
});

it('records a deposit on a recorded invoice and derives partial payment state', function () {
    $invoice = recordedDepositInvoice();

    postInvoicePayment($invoice, ['amount' => 20])
        ->assertStatus(201)
        ->assertJsonPath('data.amount', 20)
        ->assertJsonPath('data.amountUsd', 20)
        ->assertJsonPath('data.currency', 'USD')
        ->assertJsonPath('data.paidAt', '2026-10-05')
        ->assertJsonPath('data.isAuto', false);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}")
        ->assertOk()
        ->assertJsonPath('data.paidAmountUsd', 20)
        ->assertJsonPath('data.balanceDueUsd', 15)
        ->assertJsonPath('data.paymentStatus', 'partial')
        ->assertJsonPath('data.paidAt', null);
});

it('marks the invoice paid once the balance is cleared', function () {
    $invoice = recordedDepositInvoice();

    postInvoicePayment($invoice, ['amount' => 20])->assertStatus(201);

    postInvoicePayment($invoice, ['amount' => 15, 'paid_at' => '2026-10-15'])
        ->assertStatus(201);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}")
        ->assertOk()
        ->assertJsonPath('data.paidAmountUsd', 35)
        ->assertJsonPath('data.balanceDueUsd', 0)
        ->assertJsonPath('data.paymentStatus', 'paid')
        ->assertJsonPath('data.paidAt', '2026-10-15 00:00');
});

it('rejects a payment that exceeds the invoice balance', function () {
    $invoice = recordedDepositInvoice();

    postInvoicePayment($invoice, ['amount' => 20])->assertStatus(201);

    $response = postInvoicePayment($invoice, ['amount' => 20])
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422);

    // The envelope always carries the field errors next to the message.
    expect($response->json('errors')['amount'][0])
        ->toContain('remaining 15.00 USD')
        ->and(InvoicePayment::query()->count())->toBe(1);
});

it('validates the payment amount and derives the USD amount for KHR payments', function () {
    $invoice = recordedDepositInvoice();

    postInvoicePayment($invoice, ['amount' => 0])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['amount']);

    postInvoicePayment($invoice, ['amount' => 100000, 'currency' => 'KHR'])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['exchange_rate']);

    // 100,000 KHR at 10,000 KHR/USD = 10 USD against the 35 USD balance.
    postInvoicePayment($invoice, ['amount' => 100000, 'currency' => 'KHR', 'exchange_rate' => 10000])
        ->assertStatus(201)
        ->assertJsonPath('data.amountUsd', 10);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}")
        ->assertOk()
        ->assertJsonPath('data.paidAmountUsd', 10)
        ->assertJsonPath('data.balanceDueUsd', 25)
        ->assertJsonPath('data.paymentStatus', 'partial');
});

it('only accepts payments on recorded invoices', function () {
    $draft = storeInvoicePaymentInvoice(['payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT])
        ->assertStatus(201)
        ->json('data.id');

    $this->actingAs($this->admin, 'sanctum')
        ->postJson("/api/v1/direct-purchase-invoices/{$draft}/payments", [
            'amount' => 10,
            'currency' => 'USD',
            'paid_at' => '2026-10-05',
            'transaction_type' => Invoice::TRANSACTION_TYPE_CREDIT,
            'cash_request_id' => null,
        ])
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422);

    $cancelled = recordedDepositInvoice();

    $this->actingAs($this->admin, 'sanctum')
        ->patchJson("/api/v1/direct-purchase-invoices/{$cancelled->getKey()}/status", ['status' => Invoice::STATUS_CANCELLED])
        ->assertOk();

    postInvoicePayment($cancelled, ['amount' => 10])
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422);
});

it('voids a payment and restores the balance', function () {
    $invoice = recordedDepositInvoice();

    $paymentId = postInvoicePayment($invoice, ['amount' => 20])
        ->assertStatus(201)
        ->json('data.id');

    $this->actingAs($this->admin, 'sanctum')
        ->deleteJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}/payments/{$paymentId}")
        ->assertOk()
        ->assertJsonPath('data.deleted', true);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}")
        ->assertOk()
        ->assertJsonPath('data.paidAmountUsd', 0)
        ->assertJsonPath('data.balanceDueUsd', 35)
        ->assertJsonPath('data.paymentStatus', 'unpaid')
        ->assertJsonPath('data.paidAt', null);
});

it('rejects payments across invoices and branches', function () {
    $invoice = recordedDepositInvoice();
    $other = recordedDepositInvoice();

    $foreignPayment = InvoicePayment::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'invoice_id' => $other->getKey(),
    ]);

    $this->actingAs($this->admin, 'sanctum')
        ->deleteJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}/payments/{$foreignPayment->getKey()}")
        ->assertNotFound();

    $this->actingAs($this->admin, 'sanctum')
        ->postJson("/api/v1/pro-purchase-invoices/{$invoice->getKey()}/payments", [
            'amount' => 10,
            'currency' => 'USD',
            'paid_at' => '2026-10-05',
            'transaction_type' => $invoice->transaction_type,
            'cash_request_id' => $invoice->cash_request_id,
        ])
        ->assertNotFound();
});

it('auto-pays a full payment invoice with one system row', function () {
    // No payment_type in the payload → the server default is full_payment.
    $id = storeInvoicePaymentInvoice()->assertStatus(201)
        ->assertJsonPath('data.paymentType', 'full_payment')
        ->assertJsonPath('data.paymentStatus', 'paid')
        ->assertJsonPath('data.paidAmountUsd', 35)
        ->assertJsonPath('data.balanceDueUsd', 0)
        ->assertJsonPath('data.paidAt', '2026-10-01 00:00')
        ->json('data.id');

    $invoice = Invoice::query()->findOrFail($id);

    expect($invoice->payments()->where('is_auto', true)->count())->toBe(1)
        ->and((float) $invoice->payments()->where('is_auto', true)->first()->amount)->toBe(35.0);

    // The system row is not voidable — switching to deposit is.
    $this->actingAs($this->admin, 'sanctum')
        ->deleteJson("/api/v1/direct-purchase-invoices/{$id}/payments/{$invoice->payments()->where('is_auto', true)->first()->getKey()}")
        ->assertStatus(422);
});

it('keeps a deposit invoice unpaid regardless of the transaction type', function () {
    $cashRequest = CashRequest::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'type' => CashRequest::TYPE_PETTY_CASH,
        'status' => CashRequest::STATUS_APPROVED,
        'code' => 'PC-PAY-001',
        'total_usd' => 1000,
    ]);

    $id = storeInvoicePaymentInvoice([
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'cash_request_id' => $cashRequest->getKey(),
    ])
        ->assertStatus(201)
        ->assertJsonPath('data.paymentStatus', 'unpaid')
        ->assertJsonPath('data.paidAt', null)
        ->json('data.id');

    $invoice = Invoice::query()->findOrFail($id);

    expect($invoice->payments()->count())->toBe(0);
});

it('creates a deposit row from a percent of the invoice total', function () {
    $id = storeInvoicePaymentInvoice([
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        'deposit_type' => 'percent',
        'deposit_value' => 30,
    ])
        ->assertStatus(201)
        ->assertJsonPath('data.depositType', 'percent')
        ->assertJsonPath('data.depositValue', 30)
        ->assertJsonPath('data.depositDue', 10.5)
        ->assertJsonPath('data.depositDueUsd', 10.5)
        ->assertJsonPath('data.paymentStatus', 'partial')
        ->assertJsonPath('data.paidAmountUsd', 10.5)
        ->assertJsonPath('data.balanceDueUsd', 24.5)
        ->assertJsonPath('data.paidAt', null)
        ->json('data.id');

    $invoice = Invoice::query()->findOrFail($id);
    $auto = $invoice->payments()->where('is_auto', true)->sole();

    expect((float) $auto->amount)->toBe(10.5)
        ->and((float) $auto->amount_usd)->toBe(10.5)
        ->and($auto->paid_at->format('Y-m-d'))->toBe('2026-10-01')
        ->and($invoice->payments()->count())->toBe(1);
});

it('creates a deposit row from a fixed value and clears it when the amount is removed', function () {
    $id = storeInvoicePaymentInvoice([
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        'deposit_type' => 'value',
        'deposit_value' => 20,
    ])
        ->assertStatus(201)
        ->assertJsonPath('data.depositDue', 20)
        ->assertJsonPath('data.paidAmountUsd', 20)
        ->assertJsonPath('data.balanceDueUsd', 15)
        ->assertJsonPath('data.paymentStatus', 'partial')
        ->json('data.id');

    $this->actingAs($this->admin, 'sanctum')
        ->patchJson("/api/v1/direct-purchase-invoices/{$id}", invoicePaymentInvoicePayload([
            'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        ]))
        ->assertOk()
        ->assertJsonPath('data.depositType', null)
        ->assertJsonPath('data.depositValue', null)
        ->assertJsonPath('data.depositDue', null)
        ->assertJsonPath('data.paymentStatus', 'unpaid')
        ->assertJsonPath('data.paidAmountUsd', 0)
        ->assertJsonPath('data.paidAt', null);

    $invoice = Invoice::query()->findOrFail($id);

    expect($invoice->payments()->count())->toBe(0);
});

it('re-stamps the auto row when the deposit amount changes', function () {
    $id = storeInvoicePaymentInvoice([
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        'deposit_type' => 'value',
        'deposit_value' => 20,
    ])->assertStatus(201)->json('data.id');

    $this->actingAs($this->admin, 'sanctum')
        ->patchJson("/api/v1/direct-purchase-invoices/{$id}", invoicePaymentInvoicePayload([
            'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
            'deposit_type' => 'value',
            'deposit_value' => 15,
        ]))
        ->assertOk()
        ->assertJsonPath('data.depositDue', 15)
        ->assertJsonPath('data.paidAmountUsd', 15)
        ->assertJsonPath('data.balanceDueUsd', 20)
        ->assertJsonPath('data.paymentStatus', 'partial');

    expect(Invoice::query()->findOrFail($id)->payments()->where('is_auto', true)->count())->toBe(1);
});

it('switching a deposit to full payment re-stamps the auto row at the invoice total', function () {
    $id = storeInvoicePaymentInvoice([
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        'deposit_type' => 'value',
        'deposit_value' => 20,
    ])->assertStatus(201)->json('data.id');

    $this->actingAs($this->admin, 'sanctum')
        ->patchJson("/api/v1/direct-purchase-invoices/{$id}", invoicePaymentInvoicePayload([
            'payment_type' => Invoice::PAYMENT_TYPE_FULL_PAYMENT,
        ]))
        ->assertOk()
        ->assertJsonPath('data.paymentType', 'full_payment')
        ->assertJsonPath('data.depositType', null)
        ->assertJsonPath('data.depositDue', null)
        ->assertJsonPath('data.paymentStatus', 'paid')
        ->assertJsonPath('data.paidAmountUsd', 35)
        ->assertJsonPath('data.balanceDueUsd', 0);

    $invoice = Invoice::query()->findOrFail($id);
    $auto = $invoice->payments()->where('is_auto', true)->sole();

    expect((float) $auto->amount)->toBe(35.0)
        ->and($invoice->payments()->count())->toBe(1);
});

it('ignores deposit fields on a full payment invoice', function () {
    storeInvoicePaymentInvoice([
        'payment_type' => Invoice::PAYMENT_TYPE_FULL_PAYMENT,
        'deposit_type' => 'value',
        'deposit_value' => 20,
    ])
        ->assertStatus(201)
        ->assertJsonPath('data.paymentType', 'full_payment')
        ->assertJsonPath('data.depositType', null)
        ->assertJsonPath('data.depositValue', null)
        ->assertJsonPath('data.depositDue', null)
        ->assertJsonPath('data.paidAmountUsd', 35)
        ->assertJsonPath('data.paymentStatus', 'paid');
});

it('rejects a deposit percent above 100 and a value above the invoice total', function () {
    storeInvoicePaymentInvoice([
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        'deposit_type' => 'percent',
        'deposit_value' => 150,
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['deposit_value']);

    storeInvoicePaymentInvoice([
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        'deposit_type' => 'value',
        'deposit_value' => 40,
    ])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['deposit_value']);
});

it('converts a percent deposit to USD through the invoice rate', function () {
    $id = storeInvoicePaymentInvoice([
        'currency' => 'KHR',
        'exchange_rate' => 4000,
        'payment_type' => Invoice::PAYMENT_TYPE_DEPOSIT,
        'deposit_type' => 'percent',
        'deposit_value' => 30,
        'lines' => [
            ['unit_price' => 140000],
        ],
    ])
        ->assertStatus(201)
        ->assertJsonPath('data.depositDue', 420000)
        ->assertJsonPath('data.depositDueUsd', 105)
        ->assertJsonPath('data.paidAmountUsd', 105)
        ->assertJsonPath('data.balanceDueUsd', 245)
        ->assertJsonPath('data.paymentStatus', 'partial')
        ->json('data.id');

    $auto = Invoice::query()->findOrFail($id)->payments()->where('is_auto', true)->sole();

    expect((float) $auto->amount)->toBe(420000.0)
        ->and((float) $auto->amount_usd)->toBe(105.0)
        ->and((string) $auto->currency)->toBe('KHR');
});

it('stamps the invoice cash link on every ledger row', function () {
    $cashRequest = CashRequest::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'type' => CashRequest::TYPE_PETTY_CASH,
        'status' => CashRequest::STATUS_APPROVED,
        'code' => 'PC-LINK-001',
        'total_usd' => 1000,
    ]);

    $invoice = recordedDepositInvoice([
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'cash_request_id' => $cashRequest->getKey(),
    ]);

    $paymentId = postInvoicePayment($invoice, ['amount' => 20])
        ->assertStatus(201)
        ->assertJsonPath('data.transactionType', Invoice::TRANSACTION_TYPE_PETTY_CASH)
        ->assertJsonPath('data.cashRequestId', $cashRequest->getKey())
        ->json('data.id');

    $payment = InvoicePayment::query()->findOrFail($paymentId);

    expect($payment->transaction_type)->toBe(Invoice::TRANSACTION_TYPE_PETTY_CASH)
        ->and($payment->cash_request_id)->toBe($cashRequest->getKey())
        ->and(CashClearance::query()->where('cash_request_id', $cashRequest->getKey())->count())->toBe(1)
        ->and(CashClearance::query()->where('cash_request_id', $cashRequest->getKey())->firstOrFail()->lines()->count())->toBe(0);

    $secondInvoice = recordedDepositInvoice([
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'cash_request_id' => $cashRequest->getKey(),
    ]);

    postInvoicePayment($secondInvoice, ['amount' => 10])->assertStatus(201);

    expect(CashClearance::query()->where('cash_request_id', $cashRequest->getKey())->count())->toBe(1);
});

it('locks the payment cash link to the invoice head', function () {
    $cashRequest = CashRequest::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'type' => CashRequest::TYPE_PETTY_CASH,
        'status' => CashRequest::STATUS_APPROVED,
        'code' => 'PC-LOCK-001',
        'total_usd' => 1000,
    ]);

    $invoice = recordedDepositInvoice([
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'cash_request_id' => $cashRequest->getKey(),
    ]);

    postInvoicePayment($invoice, ['transaction_type' => Invoice::TRANSACTION_TYPE_CREDIT])
        ->assertStatus(422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors' => ['transaction_type']]);

    postInvoicePayment($invoice, ['cash_request_id' => null])
        ->assertStatus(422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors' => ['cash_request_id']]);

    // An absent key on a head that carries a link also fails.
    $this->actingAs($this->admin, 'sanctum')
        ->postJson("/api/v1/direct-purchase-invoices/{$invoice->getKey()}/payments", [
            'amount' => 20,
            'currency' => 'USD',
            'paid_at' => '2026-10-05',
            'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        ])
        ->assertStatus(422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors' => ['cash_request_id']]);

    expect(InvoicePayment::query()->count())->toBe(0);
});

it('carries the cash link onto the auto row and exposes it on show', function () {
    $cashRequest = CashRequest::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'type' => CashRequest::TYPE_PETTY_CASH,
        'status' => CashRequest::STATUS_APPROVED,
        'code' => 'PC-AUTO-001',
        'total_usd' => 1000,
    ]);

    $id = storeInvoicePaymentInvoice([
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'cash_request_id' => $cashRequest->getKey(),
    ])
        ->assertStatus(201)
        ->json('data.id');

    $invoice = Invoice::query()->findOrFail($id);
    $auto = $invoice->payments()->where('is_auto', true)->sole();

    expect($auto->transaction_type)->toBe(Invoice::TRANSACTION_TYPE_PETTY_CASH)
        ->and($auto->cash_request_id)->toBe($cashRequest->getKey())
        ->and(CashClearance::query()->where('cash_request_id', $cashRequest->getKey())->count())->toBe(1)
        ->and(CashClearance::query()->where('cash_request_id', $cashRequest->getKey())->firstOrFail()->lines()->count())->toBe(0);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/direct-purchase-invoices/{$id}")
        ->assertOk()
        ->assertJsonPath('data.payments.0.transactionType', Invoice::TRANSACTION_TYPE_PETTY_CASH)
        ->assertJsonPath('data.payments.0.cashRequestId', $cashRequest->getKey())
        ->assertJsonPath('data.payments.0.cashRequestCode', $cashRequest->code);
});

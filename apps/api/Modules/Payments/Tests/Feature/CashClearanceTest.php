<?php

use App\Models\User;
use Illuminate\Testing\TestResponse;
use Modules\Invoices\Models\Invoice;
use Modules\Invoices\Models\InvoiceLine;
use Modules\Organization\Models\Entity;
use Modules\Payments\Models\CashClearance;
use Modules\Payments\Models\CashRequest;
use Modules\Payments\Services\CashClearanceService;
use Spatie\Permission\Models\Role;

beforeEach(function () {
    foreach (['admin', 'staff'] as $role) {
        Role::findOrCreate($role, 'sanctum');
    }

    $this->entity = Entity::create(['code' => 'ENT-PAY', 'name' => 'Entity PAY', 'timezone' => 'UTC', 'locale' => 'en']);
    $this->otherEntity = Entity::create(['code' => 'ENT-PAY2', 'name' => 'Entity PAY2', 'timezone' => 'UTC', 'locale' => 'en']);

    $this->admin = User::factory()->create(['entity_id' => $this->entity->getKey()]);
    $this->admin->assignRole('admin');

    $this->staff = User::factory()->create(['entity_id' => $this->entity->getKey()]);
    $this->staff->assignRole('staff');
});

function clearancePayload(string $cashRequestId, array $overrides = []): array
{
    return array_replace_recursive([
        'cash_request_id' => $cashRequestId,
        'clearance_date' => '2026-06-15',
        'exchange_rate' => 1,
    ], $overrides);
}

function approvedCashRequest(array $overrides = []): CashRequest
{
    return CashRequest::factory()->approved()->create(array_merge([
        'entity_id' => test()->entity->getKey(),
        'created_by' => test()->admin->getKey(),
        'total_usd' => 500,
    ], $overrides));
}

function storeCashClearance(string $cashRequestId, array $overrides = [], ?User $user = null): TestResponse
{
    $user ??= test()->admin;

    return test()->actingAs($user, 'sanctum')
        ->postJson('/api/v1/payments/cash-clearances', clearancePayload($cashRequestId, $overrides));
}

it('requires authentication', function () {
    $this->getJson('/api/v1/payments/cash-clearances')->assertStatus(401);
});

it('forbids staff from creating cash clearances but lets them list', function () {
    $request = approvedCashRequest();

    storeCashClearance($request->getKey(), [], $this->staff)->assertStatus(403);

    expect(CashClearance::query()->count())->toBe(0);

    $this->actingAs($this->staff, 'sanctum')
        ->getJson('/api/v1/payments/cash-clearances')
        ->assertOk()
        ->assertJsonPath('meta.page', 1)
        ->assertJsonPath('meta.perPage', 20)
        ->assertJsonPath('meta.total', 0);
});

it('requires the source cash request to be approved', function () {
    $draft = CashRequest::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'created_by' => $this->admin->getKey(),
        'total_usd' => 500,
    ]);

    $response = storeCashClearance($draft->getKey())
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors' => ['cash_request_id']]);

    expect(CashClearance::query()->count())->toBe(0);
});

it('refuses to clear a source that is not petty cash', function () {
    $advance = CashRequest::factory()->advance()->approved()->create([
        'entity_id' => $this->entity->getKey(),
        'created_by' => $this->admin->getKey(),
        'total_usd' => 600,
    ]);

    $response = storeCashClearance($advance->getKey())
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors' => ['cash_request_id']]);

    expect($response->json('errors.cash_request_id'))->not->toBeEmpty()
        ->and(CashClearance::query()->count())->toBe(0);
});

it('creates a draft clearance header without stored lines', function () {
    $request = approvedCashRequest(['total_usd' => 500]);

    $response = storeCashClearance($request->getKey())->assertStatus(201);

    $response
        ->assertJsonStructure([
            'data' => ['id', 'code', 'status', 'cashRequestId', 'totalUsd', 'requestAmountUsd', 'balanceUsd', 'lines'],
        ])
        ->assertJsonPath('data.status', 'draft')
        ->assertJsonPath('data.cashRequestId', $request->getKey())
        ->assertJsonPath('data.cashRequestCode', $request->code)
        ->assertJsonPath('data.clearanceDate', '2026-06-15')
        ->assertJsonPath('data.totalUsd', 0)
        ->assertJsonPath('data.requestAmountUsd', 500)
        ->assertJsonPath('data.balanceUsd', 0)
        ->assertJsonCount(0, 'data.lines');

    expect($response->json('data.code'))->toMatch('/^PCC-\d{6}-\d{4}$/')
        ->and(CashClearance::query()->count())->toBe(1);
});

it('never stores client-supplied line payloads', function () {
    $request = approvedCashRequest(['total_usd' => 500]);

    $response = storeCashClearance($request->getKey(), [
        'lines' => [['description' => 'Client line']],
    ])->assertStatus(201);

    $response
        ->assertJsonCount(0, 'data.lines')
        ->assertJsonPath('data.totalUsd', 0)
        ->assertJsonPath('data.balanceUsd', 0);
});

it('creates a header with zero totals even when client line values are present', function () {
    $request = approvedCashRequest(['total_usd' => 100]);

    storeCashClearance($request->getKey(), [
        'lines' => [['qty' => 99, 'unit_price_usd' => 99]],
    ])
        ->assertStatus(201)
        ->assertJsonCount(0, 'data.lines')
        ->assertJsonPath('data.totalUsd', 0)
        ->assertJsonPath('data.balanceUsd', 0);
});

it('keeps the request amount on a header-only clearance', function () {
    $request = approvedCashRequest(['total_usd' => 146]);

    storeCashClearance($request->getKey())
        ->assertStatus(201)
        ->assertJsonPath('data.totalUsd', 0)
        ->assertJsonPath('data.requestAmountUsd', 146)
        ->assertJsonPath('data.balanceUsd', 0);
});

it('allows only one final clearance per cash request until the first is deleted', function () {
    $request = approvedCashRequest(['total_usd' => 500]);

    $first = storeCashClearance($request->getKey())->assertStatus(201);

    storeCashClearance($request->getKey())
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors' => ['cash_request_id']]);

    expect(CashClearance::query()->count())->toBe(1);

    $this->actingAs($this->admin, 'sanctum')
        ->deleteJson("/api/v1/payments/cash-clearances/{$first->json('data.id')}")
        ->assertOk()
        ->assertJsonPath('data.deleted', true);

    storeCashClearance($request->getKey())->assertStatus(201);

    expect(CashClearance::query()->count())->toBe(1)
        ->and(CashClearance::onlyTrashed()->count())->toBe(1);
});

it('updates draft header fields without storing lines', function () {
    $request = approvedCashRequest(['total_usd' => 500]);
    $id = storeCashClearance($request->getKey())->json('data.id');

    $payload = [
        'clearance_date' => '2026-06-20',
        'exchange_rate' => 4000,
    ];

    $this->actingAs($this->admin, 'sanctum')
        ->patchJson("/api/v1/payments/cash-clearances/{$id}", $payload)
        ->assertOk()
        ->assertJsonPath('data.clearanceDate', '2026-06-20')
        ->assertJsonPath('data.exchangeRate', 4000)
        ->assertJsonCount(0, 'data.lines')
        ->assertJsonPath('data.totalUsd', 0)
        ->assertJsonPath('data.balanceUsd', 0);

    $clearance = CashClearance::query()->with('lines')->findOrFail($id);

    expect($clearance->lines)->toHaveCount(0)
        ->and((float) $clearance->total_usd)->toBe(0.0)
        ->and((float) $clearance->balance_usd)->toBe(0.0);
});

it('updates only header fields and keeps the original request link', function () {
    $first = approvedCashRequest(['total_usd' => 500]);
    $second = approvedCashRequest(['total_usd' => 700]);
    $id = storeCashClearance($first->getKey())->json('data.id');

    $this->actingAs($this->admin, 'sanctum')
        ->patchJson("/api/v1/payments/cash-clearances/{$id}", [
            'clearance_date' => '2026-06-20',
            'exchange_rate' => 4000,
            'cash_request_id' => $second->getKey(),
        ])
        ->assertOk()
        ->assertJsonPath('data.cashRequestId', $first->getKey())
        ->assertJsonPath('data.clearanceDate', '2026-06-20');

    expect(CashClearance::query()->findOrFail($id)->cash_request_id)->toBe($first->getKey());
});

it('shows linked invoice items from the source while the clearance is draft', function () {
    $request = approvedCashRequest(['total_usd' => 500]);
    $invoice = Invoice::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'cash_request_id' => $request->getKey(),
        'cash_reference' => $request->code,
        'invoice_date' => '2026-06-10',
        'invoice_number' => 'INV-2026-001',
        'supplier_name' => 'Acme Trading',
        'supplier_phone' => '012345678',
    ]);
    $line = InvoiceLine::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'invoice_id' => $invoice->getKey(),
        'description' => 'A4 Paper',
        'po_ref' => 'PO-CCV-20260915-001',
        'item_code' => 'ITEM-A4',
        'uom' => 'box',
        'campus' => 'CEN',
        'division' => 'FIN',
        'department' => 'ACC',
        'qty' => 10,
        'unit_price' => 3,
        'discount' => 0,
        'line_total' => 30,
        'position' => 0,
    ]);
    $clearance = CashClearance::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'cash_request_id' => $request->getKey(),
        'created_by' => $this->admin->getKey(),
    ]);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/payments/cash-clearances/{$clearance->getKey()}")
        ->assertOk()
        ->assertJsonCount(1, 'data.lines')
        ->assertJsonPath('data.lines.0.id', $line->getKey())
        ->assertJsonPath('data.lines.0.invoiceNumber', 'INV-2026-001')
        ->assertJsonPath('data.lines.0.description', 'A4 Paper')
        ->assertJsonPath('data.lines.0.poRef', 'PO-CCV-20260915-001')
        ->assertJsonPath('data.lines.0.itemCode', 'ITEM-A4')
        ->assertJsonPath('data.lines.0.amountUsd', 30);

    expect($clearance->lines()->count())->toBe(0);
});

it('snapshots current linked invoice items on submit', function () {
    $request = approvedCashRequest(['total_usd' => 500]);
    $invoice = Invoice::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'cash_request_id' => $request->getKey(),
        'cash_reference' => $request->code,
        'invoice_date' => '2026-06-10',
        'invoice_number' => 'INV-2026-001',
        'supplier_name' => 'Acme Trading',
    ]);
    InvoiceLine::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'invoice_id' => $invoice->getKey(),
        'description' => 'A4 Paper',
        'po_ref' => 'PO-CCV-20260915-001',
        'item_code' => 'ITEM-A4',
        'uom' => 'box',
        'campus' => 'CEN',
        'division' => 'FIN',
        'department' => 'ACC',
        'qty' => 3,
        'unit_price' => 10,
        'discount' => 0,
        'line_total' => 30,
        'position' => 0,
    ]);
    $clearance = CashClearance::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'cash_request_id' => $request->getKey(),
        'created_by' => $this->admin->getKey(),
    ]);

    $snapshotted = app(CashClearanceService::class)->snapshotForSubmit($clearance, $this->admin);

    expect($snapshotted->lines()->count())->toBe(1)
        ->and($snapshotted->lines()->first()->invoice_number)->toBe('INV-2026-001')
        ->and($snapshotted->lines()->first()->po_ref)->toBe('PO-CCV-20260915-001')
        ->and($snapshotted->lines()->first()->item_code)->toBe('ITEM-A4')
        ->and((float) $snapshotted->total_usd)->toBe(30.0)
        ->and((float) $snapshotted->balance_usd)->toBe(470.0);
});

it('cancels a draft clearance and blocks deleting it afterwards', function () {
    $request = approvedCashRequest();
    $id = storeCashClearance($request->getKey())->json('data.id');

    $this->actingAs($this->admin, 'sanctum')
        ->patchJson("/api/v1/payments/cash-clearances/{$id}/status", ['status' => 'cancelled'])
        ->assertOk()
        ->assertJsonPath('data.status', 'cancelled');

    $response = $this->actingAs($this->admin, 'sanctum')
        ->deleteJson("/api/v1/payments/cash-clearances/{$id}")
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors']);

    expect($response->json('errors'))->toHaveKey('status')
        ->and(CashClearance::query()->find($id)->status)->toBe('cancelled')
        ->and(CashClearance::onlyTrashed()->find($id))->toBeNull();
});

it('never returns another entity cash clearance', function () {
    $foreignAdmin = User::factory()->create(['entity_id' => $this->otherEntity->getKey()]);
    $foreignAdmin->assignRole('admin');

    $ownRequest = approvedCashRequest();
    $own = storeCashClearance($ownRequest->getKey())->assertStatus(201);
    $ownId = $own->json('data.id');
    $ownCode = $own->json('data.code');

    $foreignRequest = CashRequest::factory()->approved()->create([
        'entity_id' => $this->otherEntity->getKey(),
        'created_by' => $foreignAdmin->getKey(),
        'total_usd' => 500,
    ]);

    // Codes are entity-scoped and carry no campus segment, so another month
    // keeps the foreign code apart from ours.
    $foreign = storeCashClearance($foreignRequest->getKey(), ['clearance_date' => '2026-08-15'], $foreignAdmin)
        ->assertStatus(201);
    $foreignId = $foreign->json('data.id');

    $listed = $this->actingAs($this->staff, 'sanctum')
        ->getJson('/api/v1/payments/cash-clearances')
        ->assertOk()
        ->json('data');

    expect(array_column($listed, 'code'))->toContain($ownCode)
        ->and(array_column($listed, 'code'))->not->toContain($foreign->json('data.code'))
        ->and(array_column($listed, 'id'))->toContain($ownId)
        ->and(array_column($listed, 'id'))->not->toContain($foreignId)
        ->and(array_column($listed, 'cashRequestCode'))->toContain($ownRequest->code);

    $this->actingAs($this->staff, 'sanctum')
        ->getJson("/api/v1/payments/cash-clearances/{$foreignId}")
        ->assertNotFound();
});

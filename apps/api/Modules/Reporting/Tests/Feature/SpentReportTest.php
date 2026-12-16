<?php

use App\Models\User;
use Illuminate\Support\Carbon;
use Modules\Invoices\Models\Invoice;
use Modules\Invoices\Models\InvoiceLine;
use Modules\Invoices\Models\InvoicePayment;
use Modules\Organization\Models\Entity;
use Modules\Payments\Models\CashRequest;
use Spatie\Permission\Models\Role;

beforeEach(function () {
    foreach (['admin', 'staff'] as $role) {
        Role::findOrCreate($role, 'sanctum');
    }

    $this->entity = Entity::create(['code' => 'ENT-RPT', 'name' => 'Entity RPT', 'timezone' => 'UTC', 'locale' => 'en']);
    $this->otherEntity = Entity::create(['code' => 'ENT-RPT2', 'name' => 'Entity RPT2', 'timezone' => 'UTC', 'locale' => 'en']);

    $this->admin = User::factory()->create(['entity_id' => $this->entity->getKey()]);
    $this->admin->assignRole('admin');

    $this->staff = User::factory()->create(['entity_id' => $this->entity->getKey()]);
    $this->staff->assignRole('staff');

    $this->guest = User::factory()->create(['entity_id' => $this->entity->getKey()]);

    $this->travelTo(Carbon::parse('2026-06-15 09:00:00'));
});

function spentReportRequest(array $overrides = []): CashRequest
{
    return CashRequest::factory()->approved()->create(array_replace([
        'entity_id' => test()->entity->getKey(),
        'code' => 'PC-AAA-0001',
        'request_date' => '2026-06-15',
        'total_usd' => 500,
        'campus' => 'CEN',
        'division' => 'FIN',
        'department' => 'ACC',
        'remark' => 'June petty cash.',
    ], $overrides));
}

function spentReportInvoice(CashRequest $request, array $overrides = []): Invoice
{
    // transaction_type stays null on purpose: the cash request link alone
    // must be enough to pull the invoice into the report.
    return Invoice::factory()->recorded()->create(array_replace([
        'entity_id' => test()->entity->getKey(),
        'cash_request_id' => $request->getKey(),
        'grand_total_usd' => 120,
        'vat_amount' => 0,
    ], $overrides));
}

function spentReportLine(Invoice $invoice, array $overrides = []): InvoiceLine
{
    return InvoiceLine::factory()->create(array_replace([
        'entity_id' => test()->entity->getKey(),
        'invoice_id' => $invoice->getKey(),
        'position' => 0,
        'qty' => 10,
        'unit_price' => 3.5,
        'discount' => 0,
        'line_total' => 35,
    ], $overrides));
}

function spentReportPayment(Invoice $invoice, float $amountUsd, array $overrides = []): InvoicePayment
{
    return InvoicePayment::factory()->create(array_replace([
        'entity_id' => test()->entity->getKey(),
        'invoice_id' => $invoice->getKey(),
        'amount' => $amountUsd,
        'amount_usd' => $amountUsd,
        'cash_request_id' => $invoice->cash_request_id,
    ], $overrides));
}

it('requires authentication', function () {
    $this->getJson('/api/v1/reporting/spent-report')->assertStatus(401);
    $this->getJson('/api/v1/reporting/spent-report/summary')->assertStatus(401);
    $this->getJson('/api/v1/reporting/spent-report/xxx/lines')->assertStatus(401);
});

it('forbids users without the reports.view permission', function () {
    $request = spentReportRequest();

    $this->actingAs($this->guest, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report')
        ->assertStatus(403)
        ->assertJsonPath('statusCode', 403);

    $this->actingAs($this->guest, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report/summary')
        ->assertStatus(403);

    $this->actingAs($this->guest, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$request->getKey()}/lines")
        ->assertStatus(403);
});

it('lets staff view the report', function () {
    spentReportRequest();

    $this->actingAs($this->staff, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report')
        ->assertOk()
        ->assertJsonPath('meta.total', 1);
});

it('reports requested invoiced spent and remaining per request', function () {
    $request = spentReportRequest();

    $invoice = spentReportInvoice($request, ['grand_total_usd' => 120]);
    spentReportPayment($invoice, 80);

    // A cancelled invoice releases the budget: neither invoiced nor spent.
    $cancelled = spentReportInvoice($request, ['grand_total_usd' => 999]);
    $cancelled->forceFill(['status' => Invoice::STATUS_CANCELLED])->save();
    spentReportPayment($cancelled, 999);

    // A voided payment never counts as spent.
    spentReportPayment($invoice, 999, ['deleted_at' => now()]);

    spentReportRequest([
        'code' => 'PC-BBB-0001',
        'type' => CashRequest::TYPE_ADVANCE,
        'request_date' => '2026-07-10',
        'total_usd' => 300,
    ]);

    $response = $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report')
        ->assertOk()
        ->assertJsonStructure([
            'data' => [[
                'id', 'code', 'type', 'status', 'campus', 'division', 'department',
                'requestDate', 'requestedUsd', 'invoicedUsd', 'spentUsd', 'remainingUsd',
            ]],
            'meta' => ['page', 'perPage', 'total'],
        ])
        ->assertJsonPath('meta.page', 1)
        ->assertJsonPath('meta.perPage', 20)
        ->assertJsonPath('meta.total', 2);

    $row = collect($response->json('data'))->firstWhere('code', 'PC-AAA-0001');

    expect((float) $row['requestedUsd'])->toBe(500.0)
        ->and((float) $row['invoicedUsd'])->toBe(120.0)
        ->and((float) $row['spentUsd'])->toBe(80.0)
        ->and((float) $row['remainingUsd'])->toBe(420.0)
        ->and($row['requestDate'])->toBe('2026-06-15')
        ->and($row['type'])->toBe(CashRequest::TYPE_PETTY_CASH);

    $empty = collect($response->json('data'))->firstWhere('code', 'PC-BBB-0001');

    expect((float) $empty['invoicedUsd'])->toBe(0.0)
        ->and((float) $empty['spentUsd'])->toBe(0.0)
        ->and((float) $empty['remainingUsd'])->toBe(300.0);
});

it('filters the report by date range type status and search', function () {
    spentReportRequest();
    spentReportRequest([
        'code' => 'PC-BBB-0001',
        'type' => CashRequest::TYPE_ADVANCE,
        'request_date' => '2026-07-10',
        'campus' => 'MTT',
        'remark' => 'July advance.',
    ]);
    spentReportRequest([
        'code' => 'PC-CCC-0001',
        'status' => CashRequest::STATUS_DRAFT,
        'request_date' => '2026-06-20',
        'campus' => 'PP',
        'remark' => 'Draft line.',
    ]);

    $count = fn (string $query) => $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report?{$query}")
        ->assertOk()
        ->json('meta.total');

    expect($count('date_from=2026-06-01&date_to=2026-06-30'))->toBe(2)
        ->and($count('type=advance'))->toBe(1)
        ->and($count('status=draft'))->toBe(1)
        ->and($count('search=BBB'))->toBe(1)
        ->and($count('search=nothing-matches'))->toBe(0);
});

it('rolls the whole filter up into one summary', function () {
    $request = spentReportRequest();

    $invoice = spentReportInvoice($request, ['grand_total_usd' => 120]);
    spentReportPayment($invoice, 80);

    spentReportRequest([
        'code' => 'PC-BBB-0001',
        'type' => CashRequest::TYPE_ADVANCE,
        'request_date' => '2026-07-10',
        'total_usd' => 300,
    ]);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report/summary')
        ->assertOk()
        ->assertJsonPath('data.requestedUsd', 800)
        ->assertJsonPath('data.invoicedUsd', 120)
        ->assertJsonPath('data.spentUsd', 80)
        ->assertJsonPath('data.remainingUsd', 720);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report/summary?date_to=2026-06-30')
        ->assertOk()
        ->assertJsonPath('data.requestedUsd', 500)
        ->assertJsonPath('data.invoicedUsd', 120)
        ->assertJsonPath('data.spentUsd', 80)
        ->assertJsonPath('data.remainingUsd', 420);
});

it('serves invoice lines with the paid amount allocated across them', function () {
    $request = spentReportRequest();

    $invoice = spentReportInvoice($request, ['grand_total_usd' => 45]);
    spentReportLine($invoice, ['qty' => 10, 'unit_price' => 3.5, 'line_total' => 35]);
    spentReportLine($invoice, ['qty' => 2, 'unit_price' => 5, 'line_total' => 10, 'position' => 1]);
    spentReportPayment($invoice, 20);

    // A cancelled invoice never feeds the report.
    $cancelled = spentReportInvoice($request, ['grand_total_usd' => 999]);
    $cancelled->forceFill(['status' => Invoice::STATUS_CANCELLED])->save();
    spentReportLine($cancelled);

    $response = $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$request->getKey()}/lines")
        ->assertOk()
        ->assertJsonCount(2, 'data');

    $rows = collect($response->json('data'));

    expect($rows[0]['invoiceId'])->toBe($invoice->getKey())
        ->and($rows[0]['invoiceCode'])->toBe($invoice->code)
        ->and((float) $rows[0]['amountUsd'])->toBe(35.0)
        ->and((float) $rows[0]['paidUsd'])->toBe(20.0)
        // 20 × 35/45 = 15.56; the last line takes the remainder.
        ->and((float) $rows[0]['allocatedPaidUsd'])->toBe(15.56)
        ->and((float) $rows[1]['amountUsd'])->toBe(10.0)
        ->and((float) $rows[1]['allocatedPaidUsd'])->toBe(4.44)
        ->and((float) $rows[0]['allocatedPaidUsd'] + (float) $rows[1]['allocatedPaidUsd'])->toBe(20.0);
});

it('serves lines of a cash request whose invoice carries another transaction type', function () {
    $request = spentReportRequest(['type' => CashRequest::TYPE_CASH]);

    $invoice = spentReportInvoice($request, [
        'transaction_type' => Invoice::TRANSACTION_TYPE_CREDIT,
        'grand_total_usd' => 45,
    ]);
    spentReportLine($invoice);
    spentReportPayment($invoice, 45);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$request->getKey()}/lines")
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.invoiceCode', $invoice->code)
        ->assertJsonPath('data.0.paidUsd', 45)
        ->assertJsonPath('data.0.allocatedPaidUsd', 45);
});

it('returns empty results when nothing matches', function () {
    $request = spentReportRequest();

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$request->getKey()}/lines")
        ->assertOk()
        ->assertJsonCount(0, 'data');

    $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report/summary?date_from=2030-01-01')
        ->assertOk()
        ->assertJsonPath('data.requestedUsd', 0)
        ->assertJsonPath('data.invoicedUsd', 0)
        ->assertJsonPath('data.spentUsd', 0)
        ->assertJsonPath('data.remainingUsd', 0);
});

it('hides another entity request from the report and its lines', function () {
    $foreign = CashRequest::factory()->approved()->create([
        'entity_id' => $this->otherEntity->getKey(),
        'code' => 'PC-XYZ-0001',
        'total_usd' => 100,
    ]);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report')
        ->assertOk()
        ->assertJsonPath('meta.total', 0);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$foreign->getKey()}/lines")
        ->assertNotFound();
});

it('scopes rows to requests with a non-cancelled invoice of the type', function () {
    $mixed = spentReportRequest();

    $petty = spentReportInvoice($mixed, [
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'grand_total_usd' => 120,
    ]);
    spentReportPayment($petty, 80);

    $advance = spentReportInvoice($mixed, [
        'transaction_type' => Invoice::TRANSACTION_TYPE_ADVANCE,
        'grand_total_usd' => 60,
    ]);
    spentReportPayment($advance, 30);

    // Its only advance invoice is cancelled, so the request leaves the
    // advance scope entirely.
    $onlyCancelled = spentReportRequest([
        'code' => 'PC-BBB-0001',
        'type' => CashRequest::TYPE_ADVANCE,
        'request_date' => '2026-07-10',
        'total_usd' => 300,
    ]);
    $cancelled = spentReportInvoice($onlyCancelled, [
        'transaction_type' => Invoice::TRANSACTION_TYPE_ADVANCE,
    ]);
    $cancelled->forceFill(['status' => Invoice::STATUS_CANCELLED])->save();

    // No invoice at all, so it leaves every scope.
    spentReportRequest([
        'code' => 'PC-CCC-0001',
        'type' => CashRequest::TYPE_CASH,
        'request_date' => '2026-08-10',
        'total_usd' => 100,
    ]);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report')
        ->assertOk()
        ->assertJsonPath('meta.total', 3);

    $scoped = $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report?invoice_type=advance')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.code', 'PC-AAA-0001');

    $row = collect($scoped->json('data'))->firstWhere('code', 'PC-AAA-0001');

    // The requested amount stays request-level; the aggregates narrow to
    // the invoices the scope admitted.
    expect((float) $row['requestedUsd'])->toBe(500.0)
        ->and((float) $row['invoicedUsd'])->toBe(60.0)
        ->and((float) $row['spentUsd'])->toBe(30.0)
        ->and((float) $row['remainingUsd'])->toBe(470.0);

    // The same mixed request shows different totals under the other scope.
    $pettyScoped = $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report?invoice_type=petty_cash')
        ->assertOk()
        ->assertJsonPath('meta.total', 1);

    $pettyRow = collect($pettyScoped->json('data'))->firstWhere('code', 'PC-AAA-0001');

    expect((float) $pettyRow['invoicedUsd'])->toBe(120.0)
        ->and((float) $pettyRow['spentUsd'])->toBe(80.0);
});

it('rolls a scoped filter up into one summary', function () {
    $request = spentReportRequest();

    $petty = spentReportInvoice($request, [
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'grand_total_usd' => 120,
    ]);
    spentReportPayment($petty, 80);

    $advance = spentReportInvoice($request, [
        'transaction_type' => Invoice::TRANSACTION_TYPE_ADVANCE,
        'grand_total_usd' => 60,
    ]);
    spentReportPayment($advance, 30);

    spentReportRequest([
        'code' => 'PC-BBB-0001',
        'type' => CashRequest::TYPE_ADVANCE,
        'request_date' => '2026-07-10',
        'total_usd' => 300,
    ]);

    // Only the mixed request has a non-cancelled advance invoice; its
    // requested amount stays whole while the aggregates narrow.
    $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report/summary?invoice_type=advance')
        ->assertOk()
        ->assertJsonPath('data.requestedUsd', 500)
        ->assertJsonPath('data.invoicedUsd', 60)
        ->assertJsonPath('data.spentUsd', 30)
        ->assertJsonPath('data.remainingUsd', 470);
});

it('scopes the invoice lines behind a request to the type filter', function () {
    $request = spentReportRequest();

    $advance = spentReportInvoice($request, [
        'transaction_type' => Invoice::TRANSACTION_TYPE_ADVANCE,
        'grand_total_usd' => 45,
    ]);
    spentReportLine($advance, ['qty' => 10, 'unit_price' => 3.5, 'line_total' => 35]);
    spentReportPayment($advance, 45);

    $petty = spentReportInvoice($request, [
        'transaction_type' => Invoice::TRANSACTION_TYPE_PETTY_CASH,
        'grand_total_usd' => 50,
    ]);
    spentReportLine($petty, ['qty' => 5, 'unit_price' => 10, 'line_total' => 50]);
    spentReportPayment($petty, 50);

    $response = $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$request->getKey()}/lines?invoice_type=advance")
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.invoiceCode', $advance->code)
        ->assertJsonPath('data.0.allocatedPaidUsd', 45);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$request->getKey()}/lines?invoice_type=petty_cash")
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.invoiceCode', $petty->code);

    // Without the scope both invoices stay visible.
    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$request->getKey()}/lines")
        ->assertOk()
        ->assertJsonCount(2, 'data');
});

it('rejects an unknown invoice type', function () {
    $request = spentReportRequest();

    $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report?invoice_type=rental')
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors']);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson('/api/v1/reporting/spent-report/summary?invoice_type=rental')
        ->assertStatus(422);

    $this->actingAs($this->admin, 'sanctum')
        ->getJson("/api/v1/reporting/spent-report/{$request->getKey()}/lines?invoice_type=rental")
        ->assertStatus(422);
});

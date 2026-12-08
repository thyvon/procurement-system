<?php

use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\EPurchase\Services\EPurchaseSession;
use Modules\EPurchase\Services\EPurchaseSessionService;
use Modules\Organization\Models\Entity;
use Spatie\Permission\Models\Role;

beforeEach(function () {
    Http::preventStrayRequests();

    foreach (['admin', 'staff'] as $role) {
        Role::findOrCreate($role, 'sanctum');
    }

    $this->entity = Entity::query()->create([
        'code' => 'MAIN',
        'name' => 'Main Organization',
        'timezone' => 'UTC',
        'locale' => 'en',
    ]);

    $this->user = User::factory()->create(['entity_id' => $this->entity->getKey()]);
    $this->user->assignRole('staff');

    config(['epurchase.default_entity' => 'MAIN']);
});

function seedEpurchasePeriodSession(User $user): void
{
    app(EPurchaseSessionService::class)->put($user->getAuthIdentifier(), new EPurchaseSession(
        jwt: 'company-session-jwt',
        formToken: 'form-token-abc',
        cookieHeader: 'laravel_session=abc',
        expiresAt: time() + 600,
    ));
}

function epurchasePeriodPrsPayload(array $overrides = []): array
{
    return array_replace_recursive([
        'draw' => '1',
        'recordsTotal' => 2,
        'recordsFiltered' => 2,
        'data' => [
            [
                'no' => 1,
                'id' => 24768,
                'Purpose' => 'Office stationery restock',
                'amount' => 11,
                'RefNum' => 'PR-CCV-20260915-001',
                'requester' => 'Channarak Leng',
                'created_at' => '2026-09-15 17:52:26',
                'status' => 'Checked',
                'purchase_status' => null,
            ],
            [
                'no' => 2,
                'id' => 24767,
                'Purpose' => 'A4 paper for the office',
                'amount' => 49.85,
                'RefNum' => 'PR-CCV-20260825-001',
                'requester' => 'Channarak Leng',
                'created_at' => '2026-08-25 16:42:23',
                'status' => 'Approved',
                'purchase_status' => 'Ordered',
            ],
        ],
    ], $overrides);
}

function epurchasePeriodPrDetailPayload(): array
{
    return [
        [
            'id' => 56789,
            'item_code' => 'STA-A4-001',
            'description' => 'A4 Copy Paper 80gsm',
            'qty' => 5,
            'unit_type' => 'Box',
            'currency' => 'USD',
            'status' => 'Open',
        ],
        [
            'id' => 56790,
            'item_code' => 'STA-PEN-002',
            'description' => 'Ballpoint Pen Blue',
            'qty' => 20,
            'unit_type' => 'Pcs',
            'currency' => 'USD',
            'status' => 'Open',
        ],
    ];
}

function epurchasePeriodPosPayload(array $overrides = []): array
{
    return array_replace_recursive([
        'draw' => '1',
        'recordsTotal' => 2,
        'recordsFiltered' => 2,
        'data' => [
            [
                'no' => 1,
                'id' => 1283,
                'poRefNum' => 'PO-202608-00124',
                'vendorName' => 'MANA CONSTRUCTION MATERIAL SALES',
                'purpose' => 'Site materials restock',
                'amount' => 15.4,
                'currency' => 'USD',
                'prepareByName' => 'Chanrotha Kiv',
                'created_at' => '2026-08-11 15:04:03',
                'status' => 'Acknowledge',
                'purchase_status' => 'Pending',
            ],
            [
                'no' => 3,
                'id' => 1281,
                'poRefNum' => 'PO-202603-00122',
                'vendorName' => 'M PRINTING AND ADVERTISING',
                'purpose' => 'Printing supplies',
                'amount' => 10000,
                'currency' => 'KHR',
                'prepareByName' => 'Channarak Leng',
                'created_at' => '2026-03-31 09:11:43',
                'status' => 'Approved',
                'purchase_status' => 'Pending',
            ],
        ],
    ], $overrides);
}

function epurchasePeriodPoDetailPayload(): array
{
    return [
        [
            'id' => 14628,
            'item_code' => 'PRO-SO0081',
            'description' => 'Black Refill Ink Marker',
            'qty' => 2520,
            'unit' => 'BOTTLE',
            'currency' => 'USD',
            'status' => 'Pending',
        ],
        [
            'id' => 14629,
            'item_code' => 'STA-PEN-014',
            'description' => 'Ballpoint Pen Blue 0.7mm',
            'qty' => 10,
            'unit' => 'BOX',
            'currency' => 'KHR',
            'status' => 'Approved',
        ],
    ];
}

function getEpurchasePeriodPrs(): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/prs?page=1&per_page=10');
}

function getEpurchasePeriodPrDetail(string $prId = '24760'): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/prs/'.$prId);
}

function getEpurchasePeriodPos(): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos?page=1&per_page=10');
}

function getEpurchasePeriodPoDetail(string $poId = '1283'): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos/'.$poId);
}

function putEpurchasePeriod(string $uri, array $payload): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->putJson($uri, $payload);
}

function epurchasePeriodPayload(array $overrides = []): array
{
    return array_replace_recursive([
        'period_from' => '2026-12-10',
        'period_to' => '2026-12-20',
    ], $overrides);
}

it('requires authentication', function () {
    $this->putJson('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload())
        ->assertStatus(401);

    $this->putJson('/api/v1/epurchase/prs/24768/lines/56789/period', epurchasePeriodPayload())
        ->assertStatus(401);

    $this->putJson('/api/v1/epurchase/pos/1283/period', epurchasePeriodPayload())
        ->assertStatus(401);

    $this->putJson('/api/v1/epurchase/pos/1283/lines/14628/period', epurchasePeriodPayload())
        ->assertStatus(401);
});

it('rejects non-numeric document and line ids', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/abc/period', epurchasePeriodPayload())
        ->assertNotFound()
        ->assertJsonPath('statusCode', 404);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/lines/abc/period', epurchasePeriodPayload())
        ->assertNotFound()
        ->assertJsonPath('statusCode', 404);
});

it('creates a document period on a purchase requisition', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload())
        ->assertStatus(201)
        ->assertJsonPath('data.periodFrom', '2026-12-10')
        ->assertJsonPath('data.periodTo', '2026-12-20');

    $ledger = EPurchasePeriodLedger::query()->sole();

    expect($ledger->doc_type)->toBe('pr')
        ->and((int) $ledger->doc_id)->toBe(24768)
        ->and($ledger->line_id)->toBeNull()
        ->and($ledger->entity_id)->toBe($this->entity->getKey())
        ->and($ledger->created_by)->toBe($this->user->getKey())
        ->and($ledger->updated_by)->toBe($this->user->getKey());
});

it('updates an existing document period in place', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload())
        ->assertStatus(201);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'period_from' => '2027-01-01',
        'period_to' => '2027-01-31',
    ]))
        ->assertStatus(200)
        ->assertJsonPath('data.periodFrom', '2027-01-01')
        ->assertJsonPath('data.periodTo', '2027-01-31');

    $ledger = EPurchasePeriodLedger::query()->sole();

    expect($ledger->period_from->format('Y-m-d'))->toBe('2027-01-01')
        ->and($ledger->period_to->format('Y-m-d'))->toBe('2027-01-31');
});

it('stores the document number with the period', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'doc_ref' => 'PR-CCV-20260915-001',
    ]))
        ->assertStatus(201);

    expect(EPurchasePeriodLedger::query()->sole()->doc_ref)->toBe('PR-CCV-20260915-001');
});

it('keeps the stored document number when a later save omits it', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'doc_ref' => 'PR-CCV-20260915-001',
    ]))
        ->assertStatus(201);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'period_from' => '2027-01-01',
        'period_to' => '2027-01-31',
    ]))
        ->assertStatus(200);

    $ledger = EPurchasePeriodLedger::query()->sole();

    expect($ledger->doc_ref)->toBe('PR-CCV-20260915-001')
        ->and($ledger->period_from->format('Y-m-d'))->toBe('2027-01-01');
});

it('stores the requester name with the period', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'requester' => 'Channarak Leng',
    ]))
        ->assertStatus(201);

    expect(EPurchasePeriodLedger::query()->sole()->requester)->toBe('Channarak Leng');
});

it('keeps the requester name when a later save omits it', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'requester' => 'Channarak Leng',
    ]))
        ->assertStatus(201);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'period_from' => '2027-01-01',
        'period_to' => '2027-01-31',
    ]))
        ->assertStatus(200);

    $ledger = EPurchasePeriodLedger::query()->sole();

    expect($ledger->requester)->toBe('Channarak Leng')
        ->and($ledger->period_from->format('Y-m-d'))->toBe('2027-01-01');
});

it('validates the requester name', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'requester' => str_repeat('x', 256),
    ]))
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonValidationErrors(['requester']);

    expect(EPurchasePeriodLedger::query()->count())->toBe(0);
});

it('validates the document number', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'doc_ref' => str_repeat('x', 256),
    ]))
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonValidationErrors(['doc_ref']);

    expect(EPurchasePeriodLedger::query()->count())->toBe(0);
});

it('stores the description and telegram alert recipients with the period', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'description' => 'Chase the requester before month end',
        'telegram_ids' => [777001, 777002],
    ]))
        ->assertStatus(201)
        ->assertJsonPath('data.description', 'Chase the requester before month end')
        ->assertJsonPath('data.telegramIds.0', 777001)
        ->assertJsonPath('data.telegramIds.1', 777002);

    $ledger = EPurchasePeriodLedger::query()->sole();

    expect($ledger->description)->toBe('Chase the requester before month end')
        ->and($ledger->telegram_ids)->toBe([777001, 777002]);
});

it('keeps the description and recipients when a later save omits them', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'description' => 'First note',
        'telegram_ids' => [777001],
    ]))
        ->assertStatus(201);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'period_from' => '2027-01-01',
        'period_to' => '2027-01-31',
    ]))
        ->assertStatus(200);

    $ledger = EPurchasePeriodLedger::query()->sole();

    expect($ledger->description)->toBe('First note')
        ->and($ledger->telegram_ids)->toBe([777001])
        ->and($ledger->period_from->format('Y-m-d'))->toBe('2027-01-01');
});

it('clears the description and recipients when they are sent empty', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'description' => 'First note',
        'telegram_ids' => [777001],
    ]))
        ->assertStatus(201);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'description' => null,
        'telegram_ids' => [],
    ]))
        ->assertStatus(200)
        ->assertJsonPath('data.description', null)
        ->assertJsonPath('data.telegramIds', []);

    $ledger = EPurchasePeriodLedger::query()->sole();

    expect($ledger->description)->toBeNull()
        ->and($ledger->telegram_ids)->toBe([]);
});

it('validates the description and telegram recipients', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'description' => str_repeat('x', 2001),
        'telegram_ids' => 'everyone',
    ]))
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonValidationErrors(['description', 'telegram_ids']);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'telegram_ids' => ['not-a-chat'],
    ]))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['telegram_ids.0']);

    expect(EPurchasePeriodLedger::query()->count())->toBe(0);
});

it('validates the period range', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload([
        'period_from' => '2026-12-20',
        'period_to' => '2026-12-10',
    ]))
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId', 'errors'])
        ->assertJsonValidationErrors(['period_to']);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', ['period_to' => '2026-12-20'])
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonStructure(['errors' => ['period_from']]);

    expect(EPurchasePeriodLedger::query()->count())->toBe(0);
});

it('stores a line period independently of the document period', function () {
    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload())
        ->assertStatus(201);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/lines/56789/period', epurchasePeriodPayload([
        'period_from' => '2026-12-12',
        'period_to' => '2026-12-18',
    ]))
        ->assertStatus(201)
        ->assertJsonPath('data.periodFrom', '2026-12-12');

    expect(EPurchasePeriodLedger::query()->count())->toBe(2);

    $line = EPurchasePeriodLedger::query()->whereNotNull('line_id')->sole();

    expect((int) $line->line_id)->toBe(56789)
        ->and($line->period_from->format('Y-m-d'))->toBe('2026-12-12');
});

it('merges document periods into the pr list', function () {
    seedEpurchasePeriodSession($this->user);
    Http::fake(['*getRequestList*' => Http::response(epurchasePeriodPrsPayload())]);

    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 24768,
        'period_from' => '2026-12-10',
        'period_to' => '2026-12-20',
    ]);

    getEpurchasePeriodPrs()
        ->assertOk()
        ->assertJsonPath('data.0.id', 24768)
        ->assertJsonPath('data.0.period.periodFrom', '2026-12-10')
        ->assertJsonPath('data.0.period.periodTo', '2026-12-20')
        ->assertJsonPath('data.1.period', null);
});

it('merges line periods and the document period into the pr detail', function () {
    seedEpurchasePeriodSession($this->user);
    Http::fake(['*viewDetail*' => Http::response(epurchasePeriodPrDetailPayload())]);

    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 24760,
        'period_from' => '2026-12-10',
        'period_to' => '2026-12-20',
    ]);

    EPurchasePeriodLedger::factory()->forLine(56789)->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 24760,
        'period_from' => '2026-12-12',
        'period_to' => '2026-12-18',
    ]);

    getEpurchasePeriodPrDetail('24760')
        ->assertOk()
        ->assertJsonPath('meta.period.periodFrom', '2026-12-10')
        ->assertJsonPath('meta.period.periodTo', '2026-12-20')
        ->assertJsonPath('data.0.id', 56789)
        ->assertJsonPath('data.0.period.periodFrom', '2026-12-12')
        ->assertJsonPath('data.1.period', null);
});

it('creates a document and line period on a purchase order', function () {
    putEpurchasePeriod('/api/v1/epurchase/pos/1283/period', epurchasePeriodPayload())
        ->assertStatus(201)
        ->assertJsonPath('data.periodFrom', '2026-12-10');

    putEpurchasePeriod('/api/v1/epurchase/pos/1283/lines/14628/period', epurchasePeriodPayload([
        'period_from' => '2026-12-11',
        'period_to' => '2026-12-19',
    ]))
        ->assertStatus(201);

    $ledgers = EPurchasePeriodLedger::query()->get();

    expect($ledgers)->toHaveCount(2)
        ->and($ledgers->every(fn ($ledger): bool => $ledger->doc_type === 'po'))->toBeTrue()
        ->and($ledgers->pluck('doc_id')->unique())->all()->toBe([1283]);
});

it('merges periods into the purchase order list and detail', function () {
    seedEpurchasePeriodSession($this->user);
    Http::fake([
        '*getPOList*' => Http::response(epurchasePeriodPosPayload()),
        '*viewDetail*' => Http::response(epurchasePeriodPoDetailPayload()),
    ]);

    EPurchasePeriodLedger::factory()->forPo()->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 1283,
        'period_from' => '2026-12-10',
        'period_to' => '2026-12-20',
    ]);

    EPurchasePeriodLedger::factory()->forPo()->forLine(14628)->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 1283,
        'period_from' => '2026-12-12',
        'period_to' => '2026-12-18',
    ]);

    getEpurchasePeriodPos()
        ->assertOk()
        ->assertJsonPath('data.0.id', 1283)
        ->assertJsonPath('data.0.period.periodFrom', '2026-12-10')
        ->assertJsonPath('data.1.period', null);

    getEpurchasePeriodPoDetail('1283')
        ->assertOk()
        ->assertJsonPath('meta.period.periodFrom', '2026-12-10')
        ->assertJsonPath('data.0.id', 14628)
        ->assertJsonPath('data.0.period.periodFrom', '2026-12-12')
        ->assertJsonPath('data.1.period', null);
});

it('keeps the period ledger scoped to the caller entity', function () {
    seedEpurchasePeriodSession($this->user);
    Http::fake(['*getRequestList*' => Http::response(epurchasePeriodPrsPayload())]);

    $other = Entity::query()->create([
        'code' => 'OTHER',
        'name' => 'Other Organization',
        'timezone' => 'UTC',
        'locale' => 'en',
    ]);

    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $other->getKey(),
        'doc_id' => 24768,
        'period_from' => '2026-01-01',
        'period_to' => '2026-01-31',
    ]);

    getEpurchasePeriodPrs()
        ->assertOk()
        ->assertJsonPath('data.0.period', null);

    putEpurchasePeriod('/api/v1/epurchase/prs/24768/period', epurchasePeriodPayload())
        ->assertStatus(201);

    expect(EPurchasePeriodLedger::query()->count())->toBe(1)
        ->and(EPurchasePeriodLedger::withoutGlobalScope('entity')->count())->toBe(2)
        ->and(EPurchasePeriodLedger::query()->where('entity_id', $this->entity->getKey())->count())->toBe(1);
});

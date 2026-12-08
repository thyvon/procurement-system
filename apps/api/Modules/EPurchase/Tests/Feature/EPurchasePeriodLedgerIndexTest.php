<?php

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\Organization\Models\Entity;
use Spatie\Permission\Models\Role;

beforeEach(function () {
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
});

function getEpurchasePeriodLedgerIndex(string $query = ''): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/periods'.$query);
}

it('requires authentication', function () {
    $this->getJson('/api/v1/epurchase/periods')->assertStatus(401);
});

it('returns a page of ledger rows with meta', function () {
    $document = EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'period_from' => '2026-12-10',
        'period_to' => '2026-12-20',
        'requester' => 'Channarak Leng',
        'description' => 'Chase the requester before month end',
        'telegram_ids' => [777001],
        'alerted_at' => '2026-12-01 08:00:00',
        'updated_by' => $this->user->getKey(),
        'updated_at' => '2026-12-08 12:00:00',
    ]);

    EPurchasePeriodLedger::factory()->forLine(56789)->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 24768,
        'updated_at' => '2026-12-07 12:00:00',
    ]);

    getEpurchasePeriodLedgerIndex('?page=1&per_page=1')
        ->assertOk()
        ->assertJsonPath('meta.page', 1)
        ->assertJsonPath('meta.perPage', 1)
        ->assertJsonPath('meta.total', 2)
        ->assertJsonStructure([
            'data' => [[
                'id',
                'docType',
                'docId',
                'docRef',
                'requester',
                'lineId',
                'period',
                'alertedAt',
                'daysLeft',
                'updatedBy',
                'createdAt',
                'updatedAt',
            ]],
        ])
        ->assertJsonPath('data.0.id', $document->id)
        ->assertJsonPath('data.0.docType', 'pr')
        ->assertJsonPath('data.0.docId', 24768)
        ->assertJsonPath('data.0.docRef', 'PR-CCV-20260915-001')
        ->assertJsonPath('data.0.requester', 'Channarak Leng')
        ->assertJsonPath('data.0.lineId', null)
        ->assertJsonPath('data.0.period.periodFrom', '2026-12-10')
        ->assertJsonPath('data.0.period.periodTo', '2026-12-20')
        ->assertJsonPath('data.0.period.description', 'Chase the requester before month end')
        ->assertJsonPath('data.0.period.telegramIds.0', 777001)
        ->assertJsonPath('data.0.alertedAt', '2026-12-01 08:00:00')
        ->assertJsonPath('data.0.daysLeft', fn ($days): bool => $days === (int) round(
            (Carbon::createFromFormat('Y-m-d', '2026-12-20')->getTimestamp() - Carbon::today()->getTimestamp()) / 86400
        ))
        ->assertJsonPath('data.0.updatedBy.id', $this->user->getKey())
        ->assertJsonPath('data.0.updatedBy.name', $this->user->name);
});

it('filters by document type', function () {
    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'updated_at' => '2026-12-08 12:00:00',
    ]);

    EPurchasePeriodLedger::factory()->forPo()->create([
        'entity_id' => $this->entity->getKey(),
        'updated_at' => '2026-12-07 12:00:00',
    ]);

    getEpurchasePeriodLedgerIndex('?doc_type=po')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.docType', 'po');

    getEpurchasePeriodLedgerIndex('?doc_type=pr')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.docType', 'pr');
});

it('searches by document number and upstream id', function () {
    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 24768,
        'doc_ref' => 'PR-CCV-20260915-001',
        'updated_at' => '2026-12-08 12:00:00',
    ]);

    EPurchasePeriodLedger::factory()->forPo()->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 1283,
        'updated_at' => '2026-12-07 12:00:00',
    ]);

    getEpurchasePeriodLedgerIndex('?search=CCV')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.docRef', 'PR-CCV-20260915-001');

    getEpurchasePeriodLedgerIndex('?search=1283')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.docType', 'po');
});

it('orders by most recently updated', function () {
    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 100,
        'doc_ref' => null,
        'updated_at' => '2026-01-01 00:00:00',
    ]);

    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 200,
        'doc_ref' => 'PR-NEWER-001',
        'updated_at' => '2026-06-01 00:00:00',
    ]);

    getEpurchasePeriodLedgerIndex()
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.docId', 200)
        ->assertJsonPath('data.0.docRef', 'PR-NEWER-001')
        ->assertJsonPath('data.0.updatedBy', null)
        ->assertJsonPath('data.1.docId', 100)
        ->assertJsonPath('data.1.docRef', null);
});

it('paginates the list', function () {
    foreach ([1, 2, 3] as $index) {
        EPurchasePeriodLedger::factory()->create([
            'entity_id' => $this->entity->getKey(),
            'doc_id' => 100 + $index,
            'updated_at' => sprintf('2026-%02d-01 00:00:00', $index),
        ]);
    }

    getEpurchasePeriodLedgerIndex('?page=2&per_page=2')
        ->assertOk()
        ->assertJsonPath('meta.page', 2)
        ->assertJsonPath('meta.perPage', 2)
        ->assertJsonPath('meta.total', 3)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.docId', 101);
});

it('validates the document type filter', function () {
    getEpurchasePeriodLedgerIndex('?doc_type=invoice')
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonValidationErrors(['doc_type']);
});

it('keeps the list scoped to the caller entity', function () {
    $other = Entity::query()->create([
        'code' => 'OTHER',
        'name' => 'Other Organization',
        'timezone' => 'UTC',
        'locale' => 'en',
    ]);

    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $other->getKey(),
        'doc_id' => 999,
        'updated_at' => '2026-12-08 12:00:00',
    ]);

    getEpurchasePeriodLedgerIndex()
        ->assertOk()
        ->assertJsonPath('meta.total', 0)
        ->assertJsonPath('data', []);

    EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'doc_id' => 24768,
        'updated_at' => '2026-12-08 12:00:00',
    ]);

    getEpurchasePeriodLedgerIndex()
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.docId', 24768);
});

<?php

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Queue;
use Illuminate\Testing\TestResponse;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\Organization\Models\Entity;
use Modules\Telegram\Jobs\SendTelegramAlert;
use Modules\Telegram\Models\TelegramMessage;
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

    config([
        'services.telegram.bot_token' => 'test-bot-token',
        'services.telegram.alerts_enabled' => true,
    ]);
});

function sendEpurchasePeriodAlert(string $ledgerId): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->postJson('/api/v1/epurchase/periods/'.$ledgerId.'/alert');
}

it('requires authentication', function () {
    $this->postJson('/api/v1/epurchase/periods/01JABCDEF0123456789ABCDEF/alert')
        ->assertStatus(401);
});

it('queues the alert for every configured chat and stamps the ledger', function () {
    Queue::fake();

    $ledger = EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'telegram_ids' => [777002, 777001, 777001],
        'description' => 'Chase the requester before month end',
        'period_from' => '2026-12-10',
        'period_to' => '2026-12-20',
    ]);

    sendEpurchasePeriodAlert($ledger->id)
        ->assertOk()
        ->assertJsonPath('data.id', $ledger->id)
        ->assertJsonPath('data.daysLeft', fn ($days): bool => $days === (int) round(
            (Carbon::createFromFormat('Y-m-d', '2026-12-20')->getTimestamp() - Carbon::today()->getTimestamp()) / 86400
        ));

    Queue::assertPushed(SendTelegramAlert::class, 2);

    $messages = TelegramMessage::query()->get();

    expect($messages)->toHaveCount(2)
        ->and($messages->pluck('telegram_chat_id')->sort()->values()->all())->toBe([777001, 777002])
        ->and($messages->every(fn (TelegramMessage $message): bool => $message->reference_type === 'epurchase_period_ledger'
            && $message->reference_id === $ledger->id))->toBeTrue()
        ->and($messages->first()->body)->toContain('Period alert')
        ->and($messages->first()->body)->toContain('PR-CCV-20260915-001')
        ->and($messages->first()->body)->toContain('Chase the requester before month end');

    expect($ledger->refresh()->alerted_at)->not->toBeNull();
});

it('rejects a period without alert recipients', function () {
    Queue::fake();

    $ledger = EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'telegram_ids' => null,
    ]);

    sendEpurchasePeriodAlert($ledger->id)
        ->assertStatus(422)
        ->assertJsonPath('statusCode', 422)
        ->assertJsonPath('error', 'NoAlertRecipients')
        ->assertJsonStructure(['statusCode', 'message', 'error', 'correlationId']);

    Queue::assertNothingPushed();

    expect($ledger->refresh()->alerted_at)->toBeNull();
});

it('does not send when telegram alerts are disabled', function () {
    Queue::fake();
    config(['services.telegram.alerts_enabled' => false]);

    $ledger = EPurchasePeriodLedger::factory()->create([
        'entity_id' => $this->entity->getKey(),
        'telegram_ids' => [777001],
    ]);

    sendEpurchasePeriodAlert($ledger->id)
        ->assertStatus(503)
        ->assertJsonPath('statusCode', 503)
        ->assertJsonPath('error', 'TelegramAlertsDisabled');

    Queue::assertNothingPushed();

    expect($ledger->refresh()->alerted_at)->toBeNull();
});

it('returns 404 for an unknown or foreign ledger', function () {
    sendEpurchasePeriodAlert('01JABCDEF0123456789ABCDEF')
        ->assertNotFound()
        ->assertJsonPath('statusCode', 404);

    $other = Entity::query()->create([
        'code' => 'OTHER',
        'name' => 'Other Organization',
        'timezone' => 'UTC',
        'locale' => 'en',
    ]);

    $foreign = EPurchasePeriodLedger::factory()->create([
        'entity_id' => $other->getKey(),
        'telegram_ids' => [777001],
    ]);

    sendEpurchasePeriodAlert($foreign->id)
        ->assertNotFound()
        ->assertJsonPath('statusCode', 404);
});

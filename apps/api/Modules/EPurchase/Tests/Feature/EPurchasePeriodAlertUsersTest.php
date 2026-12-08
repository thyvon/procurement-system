<?php

use App\Models\User;
use Illuminate\Testing\TestResponse;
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

function getEpurchasePeriodAlertUsers(): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/period-alert-users');
}

function createLinkedTelegramUser(string $name, int $chatId, ?string $entityId = null): User
{
    $user = User::factory()->create([
        'name' => $name,
        'entity_id' => $entityId ?? test()->entity->getKey(),
    ]);

    // telegram_chat_id is deliberately not mass-assigned (see TelegramLinkService).
    $user->forceFill(['telegram_chat_id' => $chatId])->save();

    return $user;
}

it('requires authentication', function () {
    $this->getJson('/api/v1/epurchase/period-alert-users')->assertStatus(401);
});

it('returns entity users who linked telegram, sorted by name', function () {
    createLinkedTelegramUser('Channarak Leng', 777001);
    createLinkedTelegramUser('Chanrotha Kiv', 777002);

    $unlinked = User::factory()->create([
        'name' => 'No Telegram Person',
        'entity_id' => $this->entity->getKey(),
    ]);

    $response = getEpurchasePeriodAlertUsers()
        ->assertOk()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.name', 'Channarak Leng')
        ->assertJsonPath('data.0.telegramChatId', 777001)
        ->assertJsonPath('data.1.name', 'Chanrotha Kiv')
        ->assertJsonPath('data.1.telegramChatId', 777002);

    $returnedIds = collect($response->json('data'))->pluck('id');

    expect($returnedIds)->not->toContain($unlinked->getKey());
});

it('keeps the picker scoped to the caller entity', function () {
    $other = Entity::query()->create([
        'code' => 'OTHER',
        'name' => 'Other Organization',
        'timezone' => 'UTC',
        'locale' => 'en',
    ]);

    createLinkedTelegramUser('Other Entity Person', 777003, $other->getKey());
    createLinkedTelegramUser('Same Entity Person', 777004);

    getEpurchasePeriodAlertUsers()
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.name', 'Same Entity Person')
        ->assertJsonPath('data.0.telegramChatId', 777004);
});

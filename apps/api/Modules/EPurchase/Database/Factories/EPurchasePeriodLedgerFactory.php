<?php

namespace Modules\EPurchase\Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\Organization\Models\Entity;

/**
 * One ledger period row. Tests override doc_type/doc_id/line_id per case;
 * the default is a document-level PR period.
 */
class EPurchasePeriodLedgerFactory extends Factory
{
    protected $model = EPurchasePeriodLedger::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'entity_id' => $this->resolveEntity(),
            'doc_type' => EPurchasePeriodLedger::DOC_TYPE_PR,
            'doc_id' => 24768,
            'doc_ref' => 'PR-CCV-20260915-001',
            'requester' => null,
            'description' => null,
            'telegram_ids' => null,
            'alerted_at' => null,
            'line_id' => null,
            'period_from' => '2026-12-01',
            'period_to' => '2026-12-31',
            'created_by' => null,
            'updated_by' => null,
        ];
    }

    public function forPo(): static
    {
        return $this->state(fn (array $attributes): array => [
            'doc_type' => EPurchasePeriodLedger::DOC_TYPE_PO,
            'doc_id' => 1283,
            'doc_ref' => 'PO-202608-00124',
        ]);
    }

    public function forLine(int $lineId): static
    {
        return $this->state(fn (array $attributes): array => [
            'line_id' => $lineId,
        ]);
    }

    private function resolveEntity(): string
    {
        return (Entity::query()->first()
            ?? Entity::query()->firstOrCreate(
                ['code' => 'MAIN'],
                ['name' => 'Main Organization', 'timezone' => 'UTC', 'locale' => 'en'],
            ))->getKey();
    }
}

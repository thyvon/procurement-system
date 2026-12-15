<?php

namespace Modules\Invoices\Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Modules\Invoices\Models\Invoice;
use Modules\Invoices\Models\InvoicePayment;
use Modules\Organization\Models\Entity;

/**
 * One ledger payment against an invoice. Tests override the invoice and
 * amounts per case; `amount_usd` mirrors the service conversion so
 * factory-built ledgers read consistently with API-recorded ones.
 */
class InvoicePaymentFactory extends Factory
{
    protected $model = InvoicePayment::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'entity_id' => $this->resolveEntity(),
            'invoice_id' => Invoice::factory(),
            'amount' => 100,
            'currency' => 'USD',
            'exchange_rate' => 1,
            'amount_usd' => 100,
            'paid_at' => now()->toDateString(),
            'method' => null,
            'reference' => null,
            'notes' => null,
            'transaction_type' => null,
            'cash_request_id' => null,
            'is_auto' => false,
            'created_by' => null,
            'updated_by' => null,
        ];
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

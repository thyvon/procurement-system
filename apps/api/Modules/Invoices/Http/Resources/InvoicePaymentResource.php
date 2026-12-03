<?php

namespace Modules\Invoices\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Invoices\Models\InvoicePayment;

/**
 * @mixin InvoicePayment
 */
class InvoicePaymentResource extends JsonResource
{
    /**
     * @return array{
     *     id: string,
     *     amount: float,
     *     currency: string,
     *     exchangeRate: float|null,
     *     amountUsd: float,
     *     paidAt: string|null,
     *     method: string|null,
     *     reference: string|null,
     *     notes: string|null,
     *     isAuto: bool,
     *     createdBy: string|null,
     *     createdById: int|null,
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'amount' => (float) $this->amount,
            'currency' => (string) $this->currency,
            'exchangeRate' => $this->exchange_rate !== null ? (float) $this->exchange_rate : null,
            'amountUsd' => (float) $this->amount_usd,
            'paidAt' => $this->paid_at?->format('Y-m-d'),
            'method' => $this->method,
            'reference' => $this->reference,
            'notes' => $this->notes,
            'isAuto' => (bool) $this->is_auto,
            'createdBy' => $this->whenLoaded('creator', fn () => $this->creator?->name),
            'createdById' => $this->created_by,
        ];
    }
}

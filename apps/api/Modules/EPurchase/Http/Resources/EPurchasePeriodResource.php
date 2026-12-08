<?php

namespace Modules\EPurchase\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\EPurchase\Models\EPurchasePeriodLedger;

/**
 * @mixin EPurchasePeriodLedger
 */
class EPurchasePeriodResource extends JsonResource
{
    /**
     * @return array{periodFrom: string|null, periodTo: string|null, description: string|null, telegramIds: array<int>|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'periodFrom' => $this->period_from?->format('Y-m-d'),
            'periodTo' => $this->period_to?->format('Y-m-d'),
            'description' => $this->description,
            'telegramIds' => $this->telegram_ids,
        ];
    }

    /**
     * Shaped payload for merging into upstream row arrays (`period` key),
     * or null when the document/line has no ledger row.
     *
     * @return array{periodFrom: string|null, periodTo: string|null, description: string|null, telegramIds: array<int>|null}|null
     */
    public static function payload(?EPurchasePeriodLedger $ledger, Request $request): ?array
    {
        return $ledger === null ? null : (new self($ledger))->resolve($request);
    }
}

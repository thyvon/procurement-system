<?php

namespace Modules\EPurchase\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\EPurchase\Models\EPurchasePeriodLedger;

/**
 * One row of the local period ledger for the tracking list: the upstream
 * document (by type/id and, when the client stored them, its human number
 * and requester), the period range, and who last set it.
 *
 * @mixin EPurchasePeriodLedger
 */
class EPurchasePeriodLedgerResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'docType' => $this->doc_type,
            'docId' => $this->doc_id,
            'docRef' => $this->doc_ref,
            'requester' => $this->requester,
            'lineId' => $this->line_id,
            'period' => EPurchasePeriodResource::payload($this->resource, $request),
            'alertedAt' => $this->alerted_at?->toDateTimeString(),
            'daysLeft' => $this->resource->daysLeft(),
            'updatedBy' => $this->updater === null
                ? null
                : [
                    'id' => $this->updater->id,
                    'name' => $this->updater->name,
                ],
            'createdAt' => $this->created_at?->toDateTimeString(),
            'updatedAt' => $this->updated_at?->toDateTimeString(),
        ];
    }
}

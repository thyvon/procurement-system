<?php

namespace Modules\Reporting\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Payments\Models\CashRequest;

/**
 * @mixin CashRequest
 */
class SpentReportResource extends JsonResource
{
    /**
     * `invoicedUsd` is the sum of the non-cancelled invoices drawing on the
     * request and `spentUsd` their surviving payments; `remainingUsd` is
     * requested cash still unspent (the commitment view of "remaining"
     * lives on CashRequestResource). The aggregates arrive as `withSum`
     * attributes on index rows — null means zero, not "unknown".
     *
     * @return array{
     *     id: string,
     *     code: string,
     *     type: string,
     *     status: string,
     *     campus: string,
     *     division: string,
     *     department: string,
     *     requestDate: string|null,
     *     requestedUsd: float,
     *     invoicedUsd: float,
     *     spentUsd: float,
     *     remainingUsd: float,
     * }
     */
    public function toArray(Request $request): array
    {
        $attributes = $this->resource->getAttributes();
        $requestedUsd = round((float) $this->total_usd, 2);
        $invoicedUsd = round((float) ($attributes['invoiced_usd'] ?? 0), 2);
        $spentUsd = round((float) ($attributes['spent_usd'] ?? 0), 2);

        return [
            'id' => $this->id,
            'code' => $this->code,
            'type' => $this->type,
            'status' => $this->status,
            'campus' => $this->campus,
            'division' => $this->division,
            'department' => $this->department,
            'requestDate' => $this->request_date?->format('Y-m-d'),
            'requestedUsd' => $requestedUsd,
            'invoicedUsd' => $invoicedUsd,
            'spentUsd' => $spentUsd,
            'remainingUsd' => round($requestedUsd - $spentUsd, 2),
        ];
    }
}

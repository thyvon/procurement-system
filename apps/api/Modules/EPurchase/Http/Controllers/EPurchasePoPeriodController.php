<?php

namespace Modules\EPurchase\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Modules\EPurchase\Http\Requests\UpdateEPurchasePeriodRequest;
use Modules\EPurchase\Models\EPurchasePeriodLedger;

class EPurchasePoPeriodController extends AbstractEPurchasePeriodController
{
    protected string $docType = EPurchasePeriodLedger::DOC_TYPE_PO;

    public function update(UpdateEPurchasePeriodRequest $request, string $poId): JsonResponse
    {
        return $this->upsertPeriod($request, (int) $poId, null, $request->validated());
    }

    public function updateLine(UpdateEPurchasePeriodRequest $request, string $poId, string $lineId): JsonResponse
    {
        return $this->upsertPeriod($request, (int) $poId, (int) $lineId, $request->validated());
    }
}

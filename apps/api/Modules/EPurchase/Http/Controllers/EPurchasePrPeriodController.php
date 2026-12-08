<?php

namespace Modules\EPurchase\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Modules\EPurchase\Http\Requests\UpdateEPurchasePeriodRequest;
use Modules\EPurchase\Models\EPurchasePeriodLedger;

class EPurchasePrPeriodController extends AbstractEPurchasePeriodController
{
    protected string $docType = EPurchasePeriodLedger::DOC_TYPE_PR;

    public function update(UpdateEPurchasePeriodRequest $request, string $prId): JsonResponse
    {
        return $this->upsertPeriod($request, (int) $prId, null, $request->validated());
    }

    public function updateLine(UpdateEPurchasePeriodRequest $request, string $prId, string $lineId): JsonResponse
    {
        return $this->upsertPeriod($request, (int) $prId, (int) $lineId, $request->validated());
    }
}

<?php

namespace Modules\Payments\Http\Controllers;

use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Payments\Models\CashRequest;
use Modules\Payments\Repositories\CashRequestRepositoryInterface;
use Modules\Payments\Services\AdvanceLiquidationService;
use Modules\Payments\Services\CashRequestService;
use Modules\Payments\Services\PaymentPrintService;

/**
 * The `advance` branch (AD) — the document an Advance Liquidation settles.
 */
class AdvanceRequestController extends AbstractCashRequestController
{
    public function __construct(
        CashRequestRepositoryInterface $repo,
        CashRequestService $service,
        PaymentPrintService $print,
        private readonly AdvanceLiquidationService $liquidations,
    ) {
        parent::__construct($repo, $service, $print);
    }

    protected function type(): string
    {
        return CashRequest::TYPE_ADVANCE;
    }

    /**
     * The cash actually spent against invoices linked to this request,
     * shaped as suggested liquidation lines: the prefill the advance
     * liquidation form applies when the user picks the request.
     */
    public function spentTotal(CashRequest $cashRequest): JsonResponse
    {
        $this->ensureOwned($cashRequest);
        $this->authorize('view', $cashRequest);

        return ApiResponse::success($this->liquidations->sourceSpentTotal($cashRequest));
    }
}

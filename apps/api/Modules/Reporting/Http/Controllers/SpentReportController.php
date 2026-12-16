<?php

namespace Modules\Reporting\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Payments\Models\CashRequest;
use Modules\Reporting\Http\Requests\IndexSpentReportRequest;
use Modules\Reporting\Http\Requests\LinesSpentReportRequest;
use Modules\Reporting\Http\Resources\SpentReportResource;
use Modules\Reporting\Services\SpentReportService;

/**
 * Read-only spending report: cash requests with their invoiced/spent
 * totals, a whole-filter roll-up, and the invoice lines behind one request
 * with the paid amount allocated across them.
 */
class SpentReportController extends Controller
{
    public function __construct(private readonly SpentReportService $service) {}

    public function index(IndexSpentReportRequest $request): JsonResponse
    {
        $this->authorize('reports.view');

        $paginator = $this->service->rows(
            $request->validated(),
            (int) $request->integer('per_page', 20),
            (int) $request->integer('page', 1),
        );

        return ApiResponse::success(
            SpentReportResource::collection($paginator->getCollection())->resolve($request),
            200,
            [
                'page' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        );
    }

    public function summary(IndexSpentReportRequest $request): JsonResponse
    {
        $this->authorize('reports.view');

        return ApiResponse::success($this->service->summary($request->validated()));
    }

    public function lines(LinesSpentReportRequest $request, CashRequest $cashRequest): JsonResponse
    {
        $this->authorize('reports.view');

        $invoiceType = $request->validated('invoice_type');

        return ApiResponse::success(
            $this->service->lines($cashRequest, is_string($invoiceType) ? $invoiceType : null),
        );
    }
}

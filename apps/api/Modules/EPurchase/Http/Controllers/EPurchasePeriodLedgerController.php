<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\EPurchase\Http\Requests\IndexEPurchasePeriodLedgersRequest;
use Modules\EPurchase\Http\Resources\EPurchasePeriodLedgerResource;
use Modules\EPurchase\Repositories\EPurchasePeriodLedgerRepositoryInterface;

/**
 * Read-only index of the local period ledger (document + line rows) for
 * the tracking list. Like every other e-Purchase route it needs only a
 * sanctum token: the ledger is local data keyed by the upstream ids, so no
 * company session is involved.
 */
class EPurchasePeriodLedgerController extends Controller
{
    public function __construct(
        private readonly EPurchasePeriodLedgerRepositoryInterface $periods,
    ) {}

    public function index(IndexEPurchasePeriodLedgersRequest $request): JsonResponse
    {
        $perPage = (int) $request->integer('per_page', 20);
        $page = (int) $request->integer('page', 1);
        $docType = $request->string('doc_type')->toString();
        $search = $request->string('search')->toString();

        $paginator = $this->periods->page(
            $page,
            $perPage,
            $docType === '' ? null : $docType,
            $search === '' ? null : $search,
        );

        return ApiResponse::success(
            EPurchasePeriodLedgerResource::collection($paginator->items())->resolve($request),
            200,
            [
                'page' => $page,
                'perPage' => $perPage,
                'total' => $paginator->total(),
            ]
        );
    }
}

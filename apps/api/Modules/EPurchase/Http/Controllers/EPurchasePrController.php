<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\EPurchase\Http\Requests\IndexEPurchasePrsRequest;
use Modules\EPurchase\Http\Requests\ShowEPurchasePrRequest;
use Modules\EPurchase\Http\Resources\EPurchasePrLineResource;
use Modules\EPurchase\Http\Resources\EPurchasePrResource;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\EPurchase\Services\EPurchaseSession;
use Modules\EPurchase\Services\EPurchaseSessionExpiredException;
use Modules\EPurchase\Services\EPurchaseUnavailableException;

class EPurchasePrController extends EPurchaseProxyController
{
    /**
     * Read-only proxy of the upstream purchase requisition list (server-side
     * paging/search), with document-level periods overlaid on each row.
     */
    public function index(IndexEPurchasePrsRequest $request): JsonResponse
    {
        $perPage = (int) $request->integer('per_page', 10);
        $page = (int) $request->integer('page', 1);
        $search = $request->string('search')->toString();

        try {
            /** @var array{recordsTotal: int, recordsFiltered: int, data: array<int, array<string, mixed>>} $result */
            $result = $this->withSessionRefresh(
                $request,
                fn (EPurchaseSession $session): array => $this->client->prs($session, ($page - 1) * $perPage, $perPage, $search)
            );
        } catch (EPurchaseSessionExpiredException|EPurchaseUnavailableException $exception) {
            return $this->clientFailureResponse($exception, $request);
        }

        $rows = $this->withPeriods(collect($result['data']), EPurchasePeriodLedger::DOC_TYPE_PR, $request);

        return ApiResponse::success(
            EPurchasePrResource::collection($rows)->resolve($request),
            200,
            [
                'page' => $page,
                'perPage' => $perPage,
                'total' => (int) $result['recordsFiltered'],
            ]
        );
    }

    /**
     * Read-only proxy of one upstream purchase requisition's line items,
     * with the local period ledger overlaid (line periods on `data.*`,
     * the document period in `meta.period`). When the client passes the
     * `ref` it linked the detail with, `meta.document` carries the upstream
     * header row; otherwise — or when the list lookup fails — it is null.
     * The route constrains {prId} to numbers (a non-numeric id is a 404,
     * mirroring how model binding rejects unknown record ids).
     */
    public function show(ShowEPurchasePrRequest $request, string $prId): JsonResponse
    {
        try {
            /** @var array<int, array<string, mixed>> $lines */
            $lines = $this->withSessionRefresh(
                $request,
                fn (EPurchaseSession $session): array => $this->client->prDetail($session, (int) $prId)
            );
        } catch (EPurchaseSessionExpiredException|EPurchaseUnavailableException $exception) {
            return $this->clientFailureResponse($exception, $request);
        }

        [$rows, $period] = $this->withLinePeriods(
            collect($lines),
            EPurchasePeriodLedger::DOC_TYPE_PR,
            (int) $prId,
            $request,
        );

        $ref = $request->string('ref')->toString();
        $document = $this->documentFromList(
            $request,
            EPurchasePeriodLedger::DOC_TYPE_PR,
            (int) $prId,
            $ref,
            fn (EPurchaseSession $session): array => $this->client->prs($session, 0, 10, $ref),
        );

        return ApiResponse::success(
            EPurchasePrLineResource::collection($rows)->resolve($request),
            200,
            [
                'period' => $period,
                'document' => $document !== null
                    ? (new EPurchasePrResource($document))->resolve($request)
                    : null,
            ],
        );
    }
}

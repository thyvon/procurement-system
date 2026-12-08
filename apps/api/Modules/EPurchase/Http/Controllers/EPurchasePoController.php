<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\EPurchase\Http\Requests\IndexEPurchasePosRequest;
use Modules\EPurchase\Http\Requests\ShowEPurchasePoRequest;
use Modules\EPurchase\Http\Resources\EPurchasePoLineResource;
use Modules\EPurchase\Http\Resources\EPurchasePoResource;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\EPurchase\Services\EPurchaseSession;
use Modules\EPurchase\Services\EPurchaseSessionExpiredException;
use Modules\EPurchase\Services\EPurchaseUnavailableException;

class EPurchasePoController extends EPurchaseProxyController
{
    /**
     * Read-only proxy of the upstream purchase order list (server-side
     * paging/search), with document-level periods overlaid on each row.
     */
    public function index(IndexEPurchasePosRequest $request): JsonResponse
    {
        $perPage = (int) $request->integer('per_page', 10);
        $page = (int) $request->integer('page', 1);
        $search = $request->string('search')->toString();

        try {
            /** @var array{recordsTotal: int, recordsFiltered: int, data: array<int, array<string, mixed>>} $result */
            $result = $this->withSessionRefresh(
                $request,
                fn (EPurchaseSession $session): array => $this->client->pos($session, ($page - 1) * $perPage, $perPage, $search)
            );
        } catch (EPurchaseSessionExpiredException|EPurchaseUnavailableException $exception) {
            return $this->clientFailureResponse($exception, $request);
        }

        $rows = $this->withPeriods(collect($result['data']), EPurchasePeriodLedger::DOC_TYPE_PO, $request);

        return ApiResponse::success(
            EPurchasePoResource::collection($rows)->resolve($request),
            200,
            [
                'page' => $page,
                'perPage' => $perPage,
                'total' => (int) $result['recordsFiltered'],
            ]
        );
    }

    /**
     * Read-only proxy of one upstream purchase order's line items, with the
     * local period ledger overlaid (line periods on `data.*`, the document
     * period in `meta.period`). When the client passes the `ref` it linked
     * the detail with, `meta.document` carries the upstream header row;
     * otherwise — or when the list lookup fails — it is null.
     * The route constrains {poId} to numbers (a non-numeric id is a 404,
     * mirroring how model binding rejects unknown record ids).
     */
    public function show(ShowEPurchasePoRequest $request, string $poId): JsonResponse
    {
        try {
            /** @var array<int, array<string, mixed>> $lines */
            $lines = $this->withSessionRefresh(
                $request,
                fn (EPurchaseSession $session): array => $this->client->poDetail($session, (int) $poId)
            );
        } catch (EPurchaseSessionExpiredException|EPurchaseUnavailableException $exception) {
            return $this->clientFailureResponse($exception, $request);
        }

        [$rows, $period] = $this->withLinePeriods(
            collect($lines),
            EPurchasePeriodLedger::DOC_TYPE_PO,
            (int) $poId,
            $request,
        );

        $ref = $request->string('ref')->toString();
        $document = $this->documentFromList(
            $request,
            EPurchasePeriodLedger::DOC_TYPE_PO,
            (int) $poId,
            $ref,
            fn (EPurchaseSession $session): array => $this->client->pos($session, 0, 10, $ref),
        );

        return ApiResponse::success(
            EPurchasePoLineResource::collection($rows)->resolve($request),
            200,
            [
                'period' => $period,
                'document' => $document !== null
                    ? (new EPurchasePoResource($document))->resolve($request)
                    : null,
            ],
        );
    }
}

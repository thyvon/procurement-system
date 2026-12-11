<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Modules\EPurchase\Http\Requests\IndexEPurchasePosRequest;
use Modules\EPurchase\Http\Requests\ShowEPurchasePoPdfRequest;
use Modules\EPurchase\Http\Requests\ShowEPurchasePoRequest;
use Modules\EPurchase\Http\Resources\EPurchasePoLineResource;
use Modules\EPurchase\Http\Resources\EPurchasePoResource;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\EPurchase\Services\EPurchaseSession;
use Modules\EPurchase\Services\EPurchaseSessionExpiredException;
use Modules\EPurchase\Services\EPurchaseUnavailableException;
use Symfony\Component\HttpFoundation\Response;

class EPurchasePoController extends EPurchaseProxyController
{
    /**
     * Lifetime of a cached upstream PO PDF. The company system changes a
     * document rarely; short enough that an upstream edit still shows up
     * quickly, long enough that repeat previews skip the whole upstream
     * chain (mirrors ApprovalDocumentPrinter's print-sheet TTL).
     */
    private const PDF_CACHE_TTL_MINUTES = 10;

    /**
     * Read-only proxy of the upstream purchase order list (server-side
     * paging/search), with document-level periods overlaid on each row.
     */
    public function index(IndexEPurchasePosRequest $request): JsonResponse
    {
        $perPage = (int) $request->integer('per_page', 10);
        $page = (int) $request->integer('page', 1);
        $search = $request->string('search')->toString();
        // "My PO": match the upstream prepareByName column against the
        // authenticated officer's own name — the server decides, the client
        // only toggles.
        $preparedBy = $request->boolean('mine') ? $request->user()?->name : null;

        try {
            /** @var array{recordsTotal: int, recordsFiltered: int, data: array<int, array<string, mixed>>} $result */
            $result = $this->withSessionRefresh(
                $request,
                fn (EPurchaseSession $session): array => $this->client->pos($session, ($page - 1) * $perPage, $perPage, $search, $preparedBy ?: null)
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

    /**
     * Serve the upstream PDF of one purchase order as a binary response —
     * the same contract as the local `…/print` endpoints, so the client's
     * print-preview hook frames it like any other document. The company
     * session stays server-side; the bytes are resolved through the
     * company system's own preview chain.
     *
     * Resolved bytes are cached per PO and all_signature variant for
     * PDF_CACHE_TTL_MINUTES — failures propagate uncached, so a transient
     * 502 never sticks — and the response carries a matching private
     * Cache-Control so a repeat preview in the same browser needs no
     * request at all.
     */
    public function pdf(ShowEPurchasePoPdfRequest $request, string $poId): Response
    {
        $allSignature = $request->boolean('all_signature');
        $cacheKey = 'epurchase:po-pdf:'.$poId.':'.($allSignature ? '1' : '0');

        try {
            $pdf = Cache::remember(
                $cacheKey,
                now()->addMinutes(self::PDF_CACHE_TTL_MINUTES),
                fn (): string => $this->withSessionRefresh(
                    $request,
                    fn (EPurchaseSession $session): string => $this->client->poPdf(
                        $session,
                        (int) $poId,
                        $allSignature
                    )
                )
            );
        } catch (EPurchaseSessionExpiredException|EPurchaseUnavailableException $exception) {
            return $this->clientFailureResponse($exception, $request);
        }

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="po-'.$poId.'.pdf"',
            'Cache-Control' => 'private, max-age='.(self::PDF_CACHE_TTL_MINUTES * 60),
        ]);
    }
}

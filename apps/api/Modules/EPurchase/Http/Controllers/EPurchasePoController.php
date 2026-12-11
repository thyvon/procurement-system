<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Modules\EPurchase\Http\Requests\IndexEPurchasePosRequest;
use Modules\EPurchase\Http\Requests\ShowEPurchasePoPdfRequest;
use Modules\EPurchase\Http\Requests\ShowEPurchasePoRequest;
use Modules\EPurchase\Http\Resources\EPurchaseCompanyResource;
use Modules\EPurchase\Http\Resources\EPurchasePoLineResource;
use Modules\EPurchase\Http\Resources\EPurchasePoResource;
use Modules\EPurchase\Http\Resources\EPurchaseSupplierResource;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\EPurchase\Services\EPurchaseSession;
use Modules\EPurchase\Services\EPurchaseSessionExpiredException;
use Modules\EPurchase\Services\EPurchaseUnavailableException;
use Modules\EPurchase\Services\SupplierName;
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
     * Lifetime of the cached buying-company profile. The company changes
     * its address or contacts rarely, so this runs long — every PO detail
     * would otherwise pay one extra upstream round trip for static data.
     */
    private const COMPANY_CACHE_TTL_MINUTES = 60;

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
     * the detail with, `meta.document` carries the upstream header row,
     * `meta.vendor` the supplier record behind its vendor name, and
     * `meta.company` the buying company's profile (the printed PO's "Ship
     * To" block); otherwise — or when the corresponding lookup fails — they
     * are null.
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

        $vendor = $document !== null
            ? $this->vendorFromSupplierList($request, (string) ($document['vendorName'] ?? ''))
            : null;

        $company = $document !== null
            ? $this->companyFromUpstream($request)
            : null;

        return ApiResponse::success(
            EPurchasePoLineResource::collection($rows)->resolve($request),
            200,
            [
                'period' => $period,
                'document' => $document !== null
                    ? (new EPurchasePoResource($document))->resolve($request)
                    : null,
                'vendor' => $vendor !== null
                    ? (new EPurchaseSupplierResource($vendor))->resolve($request)
                    : null,
                'company' => $company !== null
                    ? (new EPurchaseCompanyResource($company))->resolve($request)
                    : null,
            ],
        );
    }

    /**
     * Resolve the buying company's profile for a detail header (the PDF's
     * "Ship To" block). Static upstream data, so the resolved payload is
     * cached for COMPANY_CACHE_TTL_MINUTES; a failure leaves it null and
     * the detail keeps answering, mirroring documentFromList().
     *
     * @return array<string, mixed>|null the raw upstream company row
     */
    private function companyFromUpstream(Request $request): ?array
    {
        try {
            return Cache::remember(
                'epurchase:company',
                now()->addMinutes(self::COMPANY_CACHE_TTL_MINUTES),
                fn (): array => $this->withSessionRefresh(
                    $request,
                    fn (EPurchaseSession $session): array => $this->client->companyInfo($session)
                )
            );
        } catch (EPurchaseSessionExpiredException) {
            // The lines and header just succeeded on this session; a
            // rejection here only costs the company block.
            return null;
        } catch (EPurchaseUnavailableException $exception) {
            report($exception);

            return null;
        }
    }

    /**
     * Resolve the supplier record behind a PO header's vendor name.
     *
     * The upstream PO row carries only the name, so the address, phone,
     * email and payment term come from a suppliers-list search on it. Best
     * effort by contract — a miss or an upstream failure leaves the vendor
     * null and the detail keeps answering, mirroring documentFromList().
     *
     * @return array<string, mixed>|null the raw upstream supplier row
     */
    private function vendorFromSupplierList(Request $request, string $vendorName): ?array
    {
        if (trim($vendorName) === '') {
            return null;
        }

        try {
            /** @var array{recordsTotal: int, recordsFiltered: int, data: array<int, array<string, mixed>>} $result */
            $result = $this->withSessionRefresh(
                $request,
                fn (EPurchaseSession $session): array => $this->client->suppliers($session, 0, 10, $vendorName)
            );
        } catch (EPurchaseSessionExpiredException) {
            // The lines and header just succeeded on this session; a
            // rejection here only costs the vendor details.
            return null;
        } catch (EPurchaseUnavailableException $exception) {
            report($exception);

            return null;
        }

        return collect($result['data'])->first(
            fn (array $row): bool => $this->supplierMatches($row, $vendorName)
        );
    }

    /**
     * Whether an upstream supplier row is the PO's vendor: an exact,
     * case-insensitive match on the company name or the resolved display
     * name. The DataTables search behind it is fuzzy, so anything short of
     * an exact name counts as no match rather than a guess.
     *
     * @param  array<string, mixed>  $row
     */
    private function supplierMatches(array $row, string $vendorName): bool
    {
        $wanted = mb_strtolower(trim($vendorName));

        $candidates = [
            (string) ($row['company_name'] ?? ''),
            SupplierName::resolve($row),
        ];

        foreach ($candidates as $candidate) {
            if (mb_strtolower(trim($candidate)) === $wanted) {
                return true;
            }
        }

        return false;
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

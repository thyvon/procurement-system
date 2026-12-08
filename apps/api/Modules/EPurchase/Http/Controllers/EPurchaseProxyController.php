<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Modules\EPurchase\Http\Resources\EPurchasePeriodResource;
use Modules\EPurchase\Repositories\EPurchasePeriodLedgerRepositoryInterface;
use Modules\EPurchase\Services\EPurchaseClient;
use Modules\EPurchase\Services\EPurchaseSession;
use Modules\EPurchase\Services\EPurchaseSessionExpiredException;
use Modules\EPurchase\Services\EPurchaseSessionService;
use Modules\EPurchase\Services\EPurchaseUnavailableException;
use Throwable;

/**
 * Shared session + error envelope for read-only E-Purchase proxies, plus the
 * local period-ledger overlay for PR/PO reads.
 * No policy/permission for v1 — auth:sanctum only (mirrors ProductRefController).
 */
abstract class EPurchaseProxyController extends Controller
{
    public function __construct(
        protected readonly EPurchaseClient $client,
        protected readonly EPurchaseSessionService $sessions,
        protected readonly EPurchasePeriodLedgerRepositoryInterface $periods,
    ) {}

    protected function session(Request $request): ?EPurchaseSession
    {
        $user = $request->user();

        return $user !== null ? $this->sessions->get($user->getAuthIdentifier()) : null;
    }

    /**
     * Run an upstream read against the cached company session, renewing it
     * through the refresh endpoint once when the company system rejects it.
     *
     * All failures propagate so clientFailureResponse() stays the single
     * mapper: a rejected refresh or a rejected retry lands there and clears
     * the cached session.
     *
     * @param  callable(EPurchaseSession): mixed  $operation
     *
     * @throws EPurchaseSessionExpiredException when the session cannot be renewed
     * @throws EPurchaseUnavailableException when the company system is unreachable or malformed
     */
    protected function withSessionRefresh(Request $request, callable $operation): mixed
    {
        $session = $this->session($request);

        if ($session === null) {
            throw new EPurchaseSessionExpiredException('Company session expired. Please log in again.');
        }

        try {
            return $operation($session);
        } catch (EPurchaseSessionExpiredException) {
            // The cached JWT was rejected upstream — renew it, then retry once.
        }

        $refreshed = $this->client->refresh($session);

        $user = $request->user();

        if ($user !== null) {
            $this->sessions->put($user->getAuthIdentifier(), $refreshed);
        }

        return $operation($refreshed);
    }

    protected function forgetSession(Request $request): void
    {
        $user = $request->user();

        if ($user !== null) {
            $this->sessions->forget($user->getAuthIdentifier());
        }
    }

    protected function sessionExpiredResponse(): JsonResponse
    {
        return ApiResponse::error(401, 'Company session expired. Please log in again.', 'EPurchaseSessionExpired');
    }

    protected function unavailableResponse(Throwable $exception): JsonResponse
    {
        report($exception);

        return ApiResponse::error(502, 'Company list is temporarily unavailable.', 'EPurchaseUnavailable');
    }

    /**
     * Map client domain failures to the proxy error envelope.
     * SessionExpired clears the cached company session first.
     *
     * @throws Throwable when the exception is not a known proxy failure
     */
    protected function clientFailureResponse(Throwable $exception, Request $request): JsonResponse
    {
        if ($exception instanceof EPurchaseSessionExpiredException) {
            $this->forgetSession($request);

            return $this->sessionExpiredResponse();
        }

        if ($exception instanceof EPurchaseUnavailableException) {
            return $this->unavailableResponse($exception);
        }

        throw $exception;
    }

    /**
     * Overlay document-level periods onto a page of upstream rows (list column).
     *
     * @param  Collection<int, array<string, mixed>>  $rows
     * @return Collection<int, array<string, mixed>>
     */
    protected function withPeriods(Collection $rows, string $docType, Request $request): Collection
    {
        $docIds = $rows->pluck('id')->map(fn ($id): int => (int) $id)->all();

        $byDoc = $this->periods->documentPeriods($docType, $docIds)
            ->keyBy(fn ($ledger): int => (int) $ledger->doc_id);

        return $rows->map(fn (array $row): array => [
            ...$row,
            'period' => EPurchasePeriodResource::payload($byDoc->get((int) ($row['id'] ?? 0)), $request),
        ]);
    }

    /**
     * Overlay line periods onto upstream line rows and resolve the
     * document-level period for the detail `meta`.
     *
     * @param  Collection<int, array<string, mixed>>  $rows
     * @return array{0: Collection<int, array<string, mixed>>, 1: array<string, mixed>|null}
     */
    protected function withLinePeriods(Collection $rows, string $docType, int $docId, Request $request): array
    {
        $ledgers = $this->periods->forDocument($docType, $docId);

        $byLine = $ledgers
            ->filter(fn ($ledger): bool => $ledger->line_id !== null)
            ->keyBy(fn ($ledger): int => (int) $ledger->line_id);

        $overlayed = $rows->map(fn (array $row): array => [
            ...$row,
            'period' => EPurchasePeriodResource::payload($byLine->get((int) ($row['id'] ?? 0)), $request),
        ]);

        $document = $ledgers->first(fn ($ledger): bool => $ledger->line_id === null);

        return [$overlayed, EPurchasePeriodResource::payload($document, $request)];
    }

    /**
     * Resolve the upstream document header for a detail page: the detail
     * endpoint answers with lines only, so the header comes from the list,
     * located by the reference number the list page linked the detail with.
     *
     * Best effort by contract — a missing ref, an upstream list failure, or a
     * page without the document all yield null and leave the lines untouched.
     *
     * @param  callable(EPurchaseSession): array{recordsTotal: int, recordsFiltered: int, data: array<int, array<string, mixed>>}  $search
     * @return array<string, mixed>|null the upstream row with its period overlaid
     */
    protected function documentFromList(Request $request, string $docType, int $docId, string $ref, callable $search): ?array
    {
        if ($ref === '') {
            return null;
        }

        try {
            /** @var array{recordsTotal: int, recordsFiltered: int, data: array<int, array<string, mixed>>} $result */
            $result = $this->withSessionRefresh($request, $search);
        } catch (EPurchaseSessionExpiredException) {
            // The lines just succeeded on this session; a rejection here only
            // costs the header, so the detail keeps answering.
            return null;
        } catch (EPurchaseUnavailableException $exception) {
            report($exception);

            return null;
        }

        $row = collect($result['data'])->first(
            fn (array $row): bool => (int) ($row['id'] ?? 0) === $docId
        );

        return $row !== null
            ? $this->withPeriods(collect([$row]), $docType, $request)->first()
            : null;
    }
}

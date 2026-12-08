<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\EPurchase\Http\Requests\UpdateEPurchasePeriodRequest;
use Modules\EPurchase\Http\Resources\EPurchasePeriodResource;
use Modules\EPurchase\Repositories\EPurchasePeriodLedgerRepositoryInterface;

/**
 * Shared upsert for the local period ledger hanging off the upstream
 * PR/PO documents. The branch subclasses only supply the doc type and the
 * route parameter names (`{prId}` / `{poId}`); no company session is needed
 * because the ledger is keyed by the upstream id, not fetched from it.
 */
abstract class AbstractEPurchasePeriodController extends Controller
{
    protected string $docType = '';

    public function __construct(
        private readonly EPurchasePeriodLedgerRepositoryInterface $periods,
    ) {}

    /**
     * @param  array<string, mixed>  $validated
     */
    protected function upsertPeriod(UpdateEPurchasePeriodRequest $request, int $docId, ?int $lineId, array $validated): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $attributes = [
            'doc_type' => $this->docType,
            'doc_id' => $docId,
            'doc_ref' => $validated['doc_ref'] ?? null,
            'requester' => $validated['requester'] ?? null,
            'line_id' => $lineId,
            'period_from' => $validated['period_from'],
            'period_to' => $validated['period_to'],
            'created_by' => $user->getKey(),
            'updated_by' => $user->getKey(),
        ];

        // Present-key semantics: the dialog always sends both fields, and an
        // omitted key leaves whatever the ledger already stores (null/[] clears).
        foreach (['description', 'telegram_ids'] as $key) {
            if (array_key_exists($key, $validated)) {
                $attributes[$key] = $validated[$key];
            }
        }

        $ledger = $this->periods->upsert($attributes);

        return ApiResponse::success(
            new EPurchasePeriodResource($ledger),
            $ledger->wasRecentlyCreated ? 201 : 200,
        );
    }
}

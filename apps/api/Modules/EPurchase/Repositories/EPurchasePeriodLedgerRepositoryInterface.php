<?php

namespace Modules\EPurchase\Repositories;

use App\Support\Repository\RepositoryInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Modules\EPurchase\Models\EPurchasePeriodLedger;

interface EPurchasePeriodLedgerRepositoryInterface extends RepositoryInterface
{
    /**
     * Create or update the single ledger row for a document or one of its
     * lines (keyed by entity + doc_type + doc_id + line_id, where a null
     * line_id is the document row). `created_by` only applies on create;
     * updates keep the original creator and stamp `updated_by`.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function upsert(array $attributes): EPurchasePeriodLedger;

    /**
     * Document-level ledger rows for a page of upstream document ids.
     *
     * @param  array<int, int>  $docIds
     * @return Collection<int, EPurchasePeriodLedger>
     */
    public function documentPeriods(string $docType, array $docIds): Collection;

    /**
     * Every ledger row (document + lines) for one upstream document.
     *
     * @return Collection<int, EPurchasePeriodLedger>
     */
    public function forDocument(string $docType, int $docId): Collection;

    /**
     * Page of ledger rows for the tracking list, most recently changed
     * first, with the last editor eager-loaded. `search` matches the human
     * document number or the upstream document id.
     *
     * @return LengthAwarePaginator<int, EPurchasePeriodLedger>
     */
    public function page(int $page, int $perPage, ?string $docType = null, ?string $search = null): LengthAwarePaginator;
}

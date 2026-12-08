<?php

namespace Modules\EPurchase\Repositories;

use App\Support\Repository\BaseRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Modules\EPurchase\Models\EPurchasePeriodLedger;

class EPurchasePeriodLedgerRepository extends BaseRepository implements EPurchasePeriodLedgerRepositoryInterface
{
    public function __construct(EPurchasePeriodLedger $model)
    {
        parent::__construct($model);
    }

    public function upsert(array $attributes): EPurchasePeriodLedger
    {
        $lineId = $attributes['line_id'] ?? null;

        $query = $this->query()
            ->where('doc_type', $attributes['doc_type'])
            ->where('doc_id', $attributes['doc_id']);

        $query = $lineId === null
            ? $query->whereNull('line_id')
            : $query->where('line_id', $lineId);

        $ledger = $query->first();

        if ($ledger === null) {
            /** @var EPurchasePeriodLedger $ledger */
            $ledger = $this->create($attributes);

            return $ledger;
        }

        $updates = [
            'period_from' => $attributes['period_from'],
            'period_to' => $attributes['period_to'],
            // An omitted ref never wipes one already stored; the client only
            // sends doc_ref/requester when it knows the upstream header.
            'doc_ref' => $attributes['doc_ref'] ?? $ledger->doc_ref,
            'requester' => $attributes['requester'] ?? $ledger->requester,
            'updated_by' => $attributes['updated_by'] ?? null,
        ];

        // description/telegram_ids use present-key semantics: an omitted key
        // keeps what is stored, while an explicit null/[] clears the field.
        foreach (['description', 'telegram_ids'] as $key) {
            if (array_key_exists($key, $attributes)) {
                $updates[$key] = $attributes[$key];
            }
        }

        $ledger->fill($updates)->save();

        return $ledger;
    }

    public function documentPeriods(string $docType, array $docIds): Collection
    {
        if ($docIds === []) {
            return new Collection;
        }

        return $this->query()
            ->where('doc_type', $docType)
            ->whereNull('line_id')
            ->whereIn('doc_id', $docIds)
            ->get();
    }

    public function forDocument(string $docType, int $docId): Collection
    {
        return $this->query()
            ->where('doc_type', $docType)
            ->where('doc_id', $docId)
            ->get();
    }

    public function page(int $page, int $perPage, ?string $docType = null, ?string $search = null): LengthAwarePaginator
    {
        $query = $this->query()->with('updater');

        if ($docType !== null) {
            $query->where('doc_type', $docType);
        }

        if ($search !== null && $search !== '') {
            $query->where(function (Builder $query) use ($search): void {
                $query->where('doc_ref', 'like', "%{$search}%")
                    ->orWhere('doc_id', $search);
            });
        }

        return $query->orderByDesc('updated_at')
            ->paginate($perPage, ['*'], 'page', $page);
    }
}

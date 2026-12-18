<?php

namespace Modules\Approvals\Repositories;

use App\Support\Repository\BaseRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Approvals\Models\TocaEntry;

class TocaEntryRepository extends BaseRepository implements TocaEntryRepositoryInterface
{
    public function __construct(TocaEntry $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator
    {
        return $this->applySearch($this->query(), $search, ['name'])
            ->with('users:id,name')
            ->orderBy('subject_type')
            ->orderBy('min_amount')
            ->orderBy('name')
            ->orderBy('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }
}

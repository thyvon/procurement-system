<?php

namespace Modules\Products\Repositories;

use App\Support\Repository\BaseRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Products\Models\Uom;

class UomRepository extends BaseRepository implements UomRepositoryInterface
{
    public function __construct(Uom $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator
    {
        $query = $this->applySearch($this->query(), $search, ['name', 'short_name', 'code']);

        if ($isActive !== null) {
            $query->where('is_active', $isActive);
        }

        return $query
            ->with('subUnits')
            ->orderBy('name')
            ->orderBy('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }

    public function allWithSubUnits(): array
    {
        return $this->query()->with('subUnits')->orderBy('name')->get()->all();
    }
}

<?php

namespace Modules\Organization\Repositories;

use App\Support\Repository\BaseRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Organization\Models\Department;

class DepartmentRepository extends BaseRepository implements DepartmentRepositoryInterface
{
    public function __construct(Department $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator
    {
        $query = $this->applySearch($this->query(), $search, ['name', 'short_code']);

        if ($isActive !== null) {
            $query->where('is_active', $isActive);
        }

        return $query
            ->with('divisions:id')
            ->orderBy('name')
            ->orderBy('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }
}

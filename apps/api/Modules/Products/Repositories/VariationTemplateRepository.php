<?php

namespace Modules\Products\Repositories;

use App\Support\Repository\BaseRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Products\Models\VariationTemplate;

class VariationTemplateRepository extends BaseRepository implements VariationTemplateRepositoryInterface
{
    public function __construct(VariationTemplate $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator
    {
        $query = $this->applySearch($this->query(), $search, ['name']);

        if ($isActive !== null) {
            $query->where('is_active', $isActive);
        }

        return $query
            ->with('options')
            ->orderBy('name')
            ->orderBy('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }

    public function allWithOptions(): array
    {
        return $this->query()->with('options')->orderBy('name')->get()->all();
    }
}

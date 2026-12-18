<?php

namespace App\Support\Repository;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

abstract class BaseRepository implements RepositoryInterface
{
    public function __construct(protected Model $model) {}

    /**
     * @return Builder<Model>
     */
    protected function query(): Builder
    {
        return $this->model->newQuery();
    }

    public function find(string $id): ?Model
    {
        return $this->query()->find($id);
    }

    public function all(): array
    {
        return $this->query()->get()->all();
    }

    /**
     * `$isActive` is only ever passed by endpoints whose entity has an
     * `is_active` column, so callers without the flag leave it null.
     */
    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator
    {
        $query = $this->applySearch($this->query(), $search, $this->searchColumns());

        if ($isActive !== null) {
            $query->where('is_active', $isActive);
        }

        return $query->paginate($perPage, ['*'], 'page', $page);
    }

    /**
     * OR-groups a LIKE search across the given columns. Callers pass the
     * columns that make sense for their entity (name, code, …).
     *
     * @param  Builder<Model>  $query
     * @param  array<int, string>  $columns
     * @return Builder<Model>
     */
    protected function applySearch(Builder $query, ?string $search, array $columns): Builder
    {
        if (blank($search) || $columns === []) {
            return $query;
        }

        return $query->where(function (Builder $inner) use ($search, $columns) {
            foreach ($columns as $column) {
                $inner->orWhere($column, 'like', "%{$search}%");
            }
        });
    }

    /**
     * Columns `paginate()` searches when no override passes its own.
     *
     * @return array<int, string>
     */
    protected function searchColumns(): array
    {
        return [];
    }

    public function create(array $attributes): Model
    {
        $instance = $this->model->newInstance($attributes);
        $instance->save();

        return $instance;
    }

    public function update(Model $model, array $attributes): Model
    {
        $model->fill($attributes)->save();

        return $model;
    }

    public function delete(Model $model): bool
    {
        return (bool) $model->delete();
    }
}

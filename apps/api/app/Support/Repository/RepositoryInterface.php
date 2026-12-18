<?php

namespace App\Support\Repository;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Model;

interface RepositoryInterface
{
    public function find(string $id): ?Model;

    /**
     * @return array<int, Model>
     */
    public function all(): array;

    /**
     * Offset-paginated page, optionally filtered by a LIKE search across
     * the repository's searchable columns and by the `is_active` flag
     * (repositories without that column ignore `$isActive`).
     *
     * @return LengthAwarePaginator<int, Model>
     */
    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator;

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function create(array $attributes): Model;

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function update(Model $model, array $attributes): Model;

    public function delete(Model $model): bool;
}

<?php

namespace Modules\Users\Repositories;

use App\Models\User;
use App\Support\Repository\BaseRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class UserRepository extends BaseRepository implements UserRepositoryInterface
{
    public function __construct(User $model)
    {
        parent::__construct($model);
    }

    /**
     * Entity scoping is applied by the BelongsToEntity global scope,
     * reading the request's EntityContext.
     */
    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator
    {
        $query = $this->applySearch($this->query(), $search, ['name', 'email']);

        if ($isActive !== null) {
            $query->where('is_active', $isActive);
        }

        return $query
            ->with(['roles', 'currentEmployeeProfile.campus', 'currentEmployeeProfile.division', 'currentEmployeeProfile.department'])
            ->orderBy('name')
            ->orderBy('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }

    public function findByEmail(string $email): ?User
    {
        return $this->query()->where('email', $email)->first();
    }
}

<?php

namespace Modules\Telegram\Repositories;

use App\Support\Repository\BaseRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Telegram\Models\TelegramContact;

class TelegramContactRepository extends BaseRepository implements TelegramContactRepositoryInterface
{
    public function __construct(TelegramContact $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator
    {
        return $this->applySearch($this->query(), $search, ['name'])
            ->orderBy('name')
            ->orderBy('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }
}

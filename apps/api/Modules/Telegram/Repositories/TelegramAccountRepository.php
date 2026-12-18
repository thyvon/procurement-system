<?php

namespace Modules\Telegram\Repositories;

use App\Support\Repository\BaseRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Telegram\Models\TelegramAccount;

class TelegramAccountRepository extends BaseRepository implements TelegramAccountRepositoryInterface
{
    public function __construct(TelegramAccount $model)
    {
        parent::__construct($model);
    }

    public function paginate(int $perPage = 20, int $page = 1, ?string $search = null, ?bool $isActive = null): LengthAwarePaginator
    {
        return $this->applySearch($this->query(), $search, ['label'])
            ->orderBy('label')
            ->orderBy('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }
}

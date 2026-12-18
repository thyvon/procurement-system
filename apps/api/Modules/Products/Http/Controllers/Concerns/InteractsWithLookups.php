<?php

namespace Modules\Products\Http\Controllers\Concerns;

use App\Models\User;
use App\Support\Http\ApiResponse;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\ResourceCollection;
use Modules\Products\Http\Requests\IndexLookupRequest;

/**
 * Reusable CRUD for product-module lookup entities. Concrete controllers
 * provide the repository/model/resource triple plus per-request validation,
 * and inherit consistent authorization + envelope behaviour.
 */
trait InteractsWithLookups
{
    /** @return RepositoryInterface */
    abstract protected function repo();

    /** @return class-string<Model> */
    abstract protected function modelClass(): string;

    /** @return class-string<ResourceCollection> */
    abstract protected function resourceClass(): string;

    protected function doIndex(IndexLookupRequest $request): JsonResponse
    {
        $this->authorize('viewAny', $this->modelClass());

        $paginator = $this->repo()->paginate(
            (int) $request->integer('per_page', 100),
            (int) $request->integer('page', 1),
            $request->string('search')->toString(),
            $request->has('is_active') ? $request->boolean('is_active') : null,
        );

        return ApiResponse::success(
            call_user_func([$this->resourceClass(), 'collection'], $paginator->getCollection())->resolve($request),
            200,
            [
                'page' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
            ]
        );
    }

    /**
     * @param  array<string, mixed>  $data
     */
    protected function doStore(array $data): JsonResponse
    {
        $this->authorize('create', $this->modelClass());

        /** @var User $user */
        $user = request()->user();

        $model = $this->repo()->create([
            ...$data,
            'created_by' => $user->getKey(),
            'updated_by' => $user->getKey(),
        ]);

        return ApiResponse::success(new ($this->resourceClass())($model), 201);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    protected function doUpdate(Model $model, array $data): mixed
    {
        $this->authorize('update', $model);

        if (in_array('updated_by', $model->getFillable(), true)) {
            /** @var User $user */
            $user = request()->user();
            $data['updated_by'] = $user->getKey();
        }

        return new ($this->resourceClass())($this->repo()->update($model, $data));
    }

    protected function doDestroy(Model $model): JsonResponse
    {
        $this->authorize('delete', $model);

        $this->repo()->delete($model);

        return ApiResponse::success(['deleted' => true]);
    }
}

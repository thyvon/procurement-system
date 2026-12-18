<?php

namespace Modules\Users\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Approvals\Services\TocaEntryService;
use Modules\Users\Http\Requests\IndexUsersRequest;
use Modules\Users\Http\Requests\StoreUserRequest;
use Modules\Users\Http\Requests\UpdateAvatarRequest;
use Modules\Users\Http\Requests\UpdateSignatureRequest;
use Modules\Users\Http\Requests\UpdateUserRequest;
use Modules\Users\Repositories\UserRepositoryInterface;
use Modules\Users\Services\AvatarService;
use Modules\Users\Services\SignatureService;
use Modules\Users\Services\UserRoleService;

class UserController extends Controller
{
    public function __construct(
        private readonly UserRepositoryInterface $users,
        private readonly UserRoleService $roles,
        private readonly AvatarService $avatars,
        private readonly SignatureService $signatures,
        private readonly TocaEntryService $toca,
    ) {}

    public function index(IndexUsersRequest $request): JsonResponse
    {
        $this->authorize('viewAny', User::class);

        $paginator = $this->users->paginate(
            (int) $request->integer('per_page', 100),
            (int) $request->integer('page', 1),
            $request->string('search')->toString(),
            $request->has('is_active') ? $request->boolean('is_active') : null,
        );

        return ApiResponse::success(
            UserResource::collection($paginator->getCollection())->resolve($request),
            200,
            [
                'page' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
            ]
        );
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $this->authorize('create', User::class);

        /** @var User $actor */
        $actor = $request->user();

        $attributes = $request->userData();

        if ($actor->can('users.manage', 'sanctum') && $request->filled('entity_id')) {
            $attributes['entity_id'] = $request->string('entity_id')->toString();
        } else {
            $attributes['entity_id'] = $actor->entity_id;
        }

        $user = $this->users->create($attributes);
        $this->roles->syncRoles($user, $request->roleNames());

        if ($request->has('toca_entry_ids') && $actor->can('approvals.manage', 'sanctum')) {
            $this->toca->syncUserEntries($user, $request->input('toca_entry_ids'));
        }

        return ApiResponse::success(new UserResource($user->load(['roles', 'currentEmployeeProfile.campus', 'currentEmployeeProfile.division', 'currentEmployeeProfile.department'])), 201);
    }

    public function show(User $user): UserResource
    {
        $this->authorize('view', $user);

        return new UserResource($user->load(['roles', 'currentEmployeeProfile.campus', 'currentEmployeeProfile.division', 'currentEmployeeProfile.department']));
    }

    public function update(UpdateUserRequest $request, User $user): UserResource
    {
        $this->authorize('update', $user);

        /** @var User $actor */
        $actor = $request->user();

        $data = collect($request->validated())->except(['roles', 'toca_entry_ids', 'current_password'])->all();

        if ($data !== []) {
            $this->users->update($user, $data);
        }

        if ($request->has('roles') && $actor->can('users.manage', 'sanctum')) {
            $this->roles->syncRoles($user, $request->input('roles'));
        }

        if ($request->has('toca_entry_ids') && $actor->can('approvals.manage', 'sanctum')) {
            $this->toca->syncUserEntries($user, $request->input('toca_entry_ids'));
        }

        return new UserResource($user->refresh()->load(['roles', 'currentEmployeeProfile.campus', 'currentEmployeeProfile.division', 'currentEmployeeProfile.department']));
    }

    public function destroy(User $user): JsonResponse
    {
        $this->authorize('delete', $user);

        $this->roles->deactivate($user);

        return ApiResponse::success(['deactivated' => true]);
    }

    public function updateAvatar(UpdateAvatarRequest $request, User $user): UserResource
    {
        $this->authorize('update', $user);

        $this->avatars->replaceWithUpload($user, $request->file('image'));

        return new UserResource($user->refresh()->load(['currentEmployeeProfile.campus', 'currentEmployeeProfile.division', 'currentEmployeeProfile.department']));
    }

    public function updateSignature(UpdateSignatureRequest $request, User $user): UserResource
    {
        $this->authorize('update', $user);

        $this->signatures->replaceWithUpload($user, $request->file('image'));

        return new UserResource($user->refresh()->load(['currentEmployeeProfile.campus', 'currentEmployeeProfile.division', 'currentEmployeeProfile.department']));
    }
}

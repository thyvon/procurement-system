<?php

namespace Modules\Approvals\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Approvals\Http\Requests\IndexApprovalFlowsRequest;
use Modules\Approvals\Http\Requests\StoreApprovalFlowRequest;
use Modules\Approvals\Http\Requests\UpdateApprovalFlowRequest;
use Modules\Approvals\Http\Resources\ApprovalFlowResource;
use Modules\Approvals\Models\ApprovalFlow;
use Modules\Approvals\Services\ApprovalFlowService;

class ApprovalFlowController extends Controller
{
    public function __construct(
        private readonly ApprovalFlowService $service,
    ) {}

    public function index(IndexApprovalFlowsRequest $request): JsonResponse
    {
        $this->authorize('viewAny', ApprovalFlow::class);

        $query = ApprovalFlow::query()->with(['steps', 'setting']);

        $search = $request->string('search')->toString();
        if ($search !== '') {
            $query->where(function ($inner) use ($search) {
                $inner->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%");
            });
        }

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $paginator = $query
            ->orderBy('min_amount')
            ->orderBy('created_at')
            ->orderBy('id')
            ->paginate(
                (int) $request->integer('per_page', 100),
                ['*'],
                'page',
                (int) $request->integer('page', 1),
            );

        return ApiResponse::success(
            ApprovalFlowResource::collection($paginator->getCollection())->resolve($request),
            200,
            [
                'page' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
            ]
        );
    }

    public function store(StoreApprovalFlowRequest $request): JsonResponse
    {
        $this->authorize('create', ApprovalFlow::class);

        /** @var User $user */
        $user = $request->user();

        $flow = $this->service->create($request->validated(), $user);

        return ApiResponse::success(new ApprovalFlowResource($flow), 201);
    }

    public function show(ApprovalFlow $flow): JsonResponse
    {
        $this->authorize('view', $flow);

        return ApiResponse::success(new ApprovalFlowResource($flow->load(['steps', 'setting'])));
    }

    public function update(UpdateApprovalFlowRequest $request, ApprovalFlow $flow): JsonResponse
    {
        $this->authorize('update', $flow);

        /** @var User $user */
        $user = $request->user();

        return ApiResponse::success(new ApprovalFlowResource($this->service->update($flow, $request->validated(), $user)));
    }

    public function destroy(ApprovalFlow $flow): JsonResponse
    {
        $this->authorize('delete', $flow);

        $this->service->destroy($flow);

        return ApiResponse::success(['deleted' => true]);
    }
}

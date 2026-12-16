<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\EPurchase\Http\Resources\EPurchasePeriodAlertUserResource;

/**
 * Linked-Telegram users of the caller's entity for the period dialog's
 * alert-recipient picker. A dedicated route keeps period editing free of
 * the users.view permission the admin user list requires.
 */
class EPurchasePeriodAlertUserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        // Bounded feed for the recipient picker: the dialog filters
        // client-side, so an unbounded list would also mean an unbounded
        // DOM. 500 covers realistic linked-Telegram populations.
        $users = User::query()
            ->whereNotNull('telegram_chat_id')
            ->orderBy('name')
            ->limit(500)
            ->get();

        return ApiResponse::success(
            EPurchasePeriodAlertUserResource::collection($users)->resolve($request),
            200,
        );
    }
}

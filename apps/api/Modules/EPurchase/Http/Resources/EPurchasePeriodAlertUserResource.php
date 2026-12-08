<?php

namespace Modules\EPurchase\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Picker entry for the period dialog's alert recipients: the display name
 * plus the Telegram chat the alert would be sent to.
 *
 * @mixin User
 */
class EPurchasePeriodAlertUserResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, telegramChatId: int}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'telegramChatId' => $this->telegram_chat_id,
        ];
    }
}

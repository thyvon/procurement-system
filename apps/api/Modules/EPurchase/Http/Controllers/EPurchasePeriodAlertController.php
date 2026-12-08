<?php

namespace Modules\EPurchase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\Http\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\EPurchase\Http\Resources\EPurchasePeriodLedgerResource;
use Modules\EPurchase\Models\EPurchasePeriodLedger;
use Modules\Telegram\Services\TelegramGateway;

/**
 * Manual "send now" for a ledger row's period alert: queues one bot
 * message per configured chat through the shared Telegram gateway and
 * stamps alerted_at so the tracking list can show the alert state. The
 * automatic pre-expiry alert will stamp the same column later.
 */
class EPurchasePeriodAlertController extends Controller
{
    public function send(Request $request, string $id): JsonResponse
    {
        $ledger = EPurchasePeriodLedger::query()->find($id);

        if ($ledger === null) {
            abort(404);
        }

        $chatIds = array_values(array_unique(array_map('intval', $ledger->telegram_ids ?? [])));

        if ($chatIds === []) {
            return ApiResponse::error(422, 'No alert recipients are configured for this period.', 'NoAlertRecipients');
        }

        if (blank(config('services.telegram.bot_token')) || ! (bool) config('services.telegram.alerts_enabled', true)) {
            return ApiResponse::error(503, 'Telegram alerts are not configured.', 'TelegramAlertsDisabled');
        }

        $body = self::body($ledger);

        foreach ($chatIds as $chatId) {
            app(TelegramGateway::class)->sendBotAlert(
                chatId: $chatId,
                body: $body,
                idempotencyKey: 'period-alert:'.$ledger->getKey().':'.$chatId.':'.now()->timestamp,
                entityId: (string) $ledger->entity_id,
                reference: [
                    'reference_type' => 'epurchase_period_ledger',
                    'reference_id' => (string) $ledger->getKey(),
                ],
            );
        }

        // alerted_at only: "Set By" keeps naming whoever set the period,
        // and an alert must not reorder the list as a period change would.
        $ledger->fill(['alerted_at' => now()])->save();

        return ApiResponse::success(new EPurchasePeriodLedgerResource($ledger), 200);
    }

    /**
     * Telegram HTML in the plain modern-bot style of ApprovalAlertMessage:
     * a bold headline, a blank line, then one icon-labelled field per line.
     */
    private static function body(EPurchasePeriodLedger $ledger): string
    {
        $fields = ['📄 Document: '.e($ledger->doc_ref ?? ('#'.$ledger->doc_id))];

        if ($ledger->period_from !== null || $ledger->period_to !== null) {
            $range = ($ledger->period_from?->format('Y-m-d') ?? '?').' → '.($ledger->period_to?->format('Y-m-d') ?? '?');
            $daysLeft = $ledger->daysLeft();

            if ($daysLeft !== null && $daysLeft >= 0) {
                $range .= ' ('.($daysLeft === 0 ? 'ends today' : $daysLeft.' days left').')';
            }

            $fields[] = '📅 Period: '.e($range);
        }

        if (filled($ledger->description)) {
            $fields[] = '📝 Note: '.e($ledger->description);
        }

        return implode("\n\n", [
            '<b>⏰ Period alert</b>',
            implode("\n", $fields),
        ]);
    }
}

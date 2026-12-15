<?php

namespace Modules\Invoices\Services;

use App\Models\User;
use App\Support\Currency;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Invoices\Models\Invoice;
use Modules\Invoices\Models\InvoicePayment;
use Modules\Payments\Services\CashClearanceService;

/**
 * Owns every write on the invoice payment ledger and the derived paid-ness
 * columns on invoices (`paid_amount_usd`, `payment_status`, `paid_at`).
 * The ledger is the single source of truth: a Full Payment invoice carries
 * one system-created full-amount row, a Deposit invoice with an amount
 * carries one system-created deposit row, and every other payment finance
 * records accumulates on top — every write ends in `syncDerived()` so the
 * header always reflects the surviving rows.
 */
class InvoicePaymentService
{
    public function __construct(private readonly CashClearanceService $clearances) {}

    /**
     * @param  array<string, mixed>  $data  from StoreInvoicePaymentRequest
     */
    public function store(Invoice $invoice, array $data, User $user): InvoicePayment
    {
        if ($invoice->status !== Invoice::STATUS_RECORDED) {
            throw ValidationException::withMessages([
                'status' => "An invoice with status '{$invoice->status}' cannot accept payments.",
            ]);
        }

        $amount = round((float) $data['amount'], 2);
        $amountUsd = Currency::toUsd($amount, (string) $data['currency'], (float) ($data['exchange_rate'] ?? 0));

        $paidUsd = (float) $invoice->paid_amount_usd;
        $totalUsd = (float) $invoice->grand_total_usd;

        if (round($paidUsd + $amountUsd, 2) > round($totalUsd, 2)) {
            throw ValidationException::withMessages([
                'amount' => sprintf(
                    'Payment amount (%s USD) exceeds the invoice balance: total %s USD, already paid %s USD, remaining %s USD.',
                    number_format($amountUsd, 2, '.', ''),
                    number_format($totalUsd, 2, '.', ''),
                    number_format($paidUsd, 2, '.', ''),
                    number_format(max($totalUsd - $paidUsd, 0), 2, '.', ''),
                ),
            ]);
        }

        return DB::transaction(function () use ($invoice, $data, $user, $amount, $amountUsd): InvoicePayment {
            $payment = InvoicePayment::create([
                'entity_id' => $invoice->entity_id,
                'invoice_id' => $invoice->getKey(),
                'amount' => $amount,
                'currency' => $data['currency'],
                'exchange_rate' => $data['exchange_rate'] ?? null,
                'amount_usd' => $amountUsd,
                'paid_at' => $data['paid_at'],
                'method' => $data['method'] ?? null,
                'reference' => $data['reference'] ?? null,
                'notes' => $data['notes'] ?? null,
                'transaction_type' => $data['transaction_type'],
                'cash_request_id' => $data['cash_request_id'],
                'is_auto' => false,
                'created_by' => $user->getKey(),
                'updated_by' => $user->getKey(),
            ]);

            $this->syncDerived($invoice, $user);

            return $payment;
        });
    }

    /**
     * Voiding is a soft delete so the row stays as history; system rows are
     * never voidable — a Full Payment row is replaced by switching the
     * payment type to deposit (while still a draft), a Deposit row by
     * changing or clearing the deposit on the invoice.
     */
    public function void(InvoicePayment $payment, User $user): void
    {
        if ($payment->is_auto) {
            throw ValidationException::withMessages([
                'payment' => 'A system-created payment cannot be voided; change the payment type or the deposit on the invoice instead.',
            ]);
        }

        DB::transaction(function () use ($payment, $user): void {
            $payment->update(['updated_by' => $user->getKey()]);
            $payment->delete();

            $invoice = Invoice::query()->find($payment->invoice_id);

            if ($invoice !== null) {
                $this->syncDerived($invoice, $user);
            }
        });
    }

    /**
     * The single owner of derived state: keeps the system row in step with
     * the invoice (a full-amount row for Full Payment, a deposit-amount row
     * for a Deposit carrying an amount, removed when neither applies), then
     * recomputes `paid_amount_usd`, `payment_status` and `paid_at` from the
     * surviving ledger rows. Writes only when something actually changed.
     */
    public function syncDerived(Invoice $invoice, User $user): void
    {
        $attributes = $this->resolveAutoPaymentAttributes($invoice);

        if ($attributes !== null) {
            $this->syncAutoPayment($invoice, $attributes);
        } else {
            $invoice->payments()->where('is_auto', true)->forceDelete();
        }

        $invoice->load('payments');

        $paidUsd = round((float) $invoice->payments->sum('amount_usd'), 2);
        $balance = round((float) $invoice->grand_total_usd - $paidUsd, 2);

        $paymentStatus = match (true) {
            $balance <= 0 => Invoice::PAYMENT_STATUS_PAID,
            $paidUsd <= 0 => Invoice::PAYMENT_STATUS_UNPAID,
            default => Invoice::PAYMENT_STATUS_PARTIAL,
        };

        $paidAt = $paymentStatus === Invoice::PAYMENT_STATUS_PAID
            ? $invoice->payments->sortByDesc('paid_at')->first()?->paid_at
            : null;

        $changed = (float) $invoice->paid_amount_usd !== $paidUsd
            || $invoice->payment_status !== $paymentStatus
            || $invoice->paid_at?->format('Y-m-d') !== $paidAt?->format('Y-m-d');

        if ($changed) {
            $invoice->update([
                'paid_amount_usd' => $paidUsd,
                'payment_status' => $paymentStatus,
                'paid_at' => $paidAt,
            ]);
        }

        if ($invoice->payments->isNotEmpty()) {
            $this->clearances->ensureDraftForPettyCashRequest($invoice, $user);
        }
    }

    /**
     * What the system row must cover on this invoice: a Full Payment row
     * mirrors the whole total, a Deposit row the deposit due; the date
     * follows the invoice date — so editing a draft re-stamps the row
     * exactly like the old `derivePaidAt()` used to. The cash link always
     * mirrors the invoice head. Null when no auto row belongs (a Deposit
     * without an amount).
     *
     * @return array{amount: float, currency: string, exchange_rate: float, amount_usd: float, paid_at: mixed, transaction_type: string|null, cash_request_id: string|null}|null
     */
    private function resolveAutoPaymentAttributes(Invoice $invoice): ?array
    {
        $link = [
            'transaction_type' => $invoice->transaction_type,
            'cash_request_id' => $invoice->cash_request_id,
        ];

        if ($invoice->payment_type === Invoice::PAYMENT_TYPE_FULL_PAYMENT) {
            return [
                'amount' => $invoice->total,
                'currency' => $invoice->currency,
                'exchange_rate' => $invoice->exchange_rate,
                'amount_usd' => $invoice->grand_total_usd,
                'paid_at' => $invoice->invoice_date,
                ...$link,
            ];
        }

        $depositDue = $invoice->depositDue();

        if ($depositDue === null) {
            return null;
        }

        return [
            'amount' => $depositDue,
            'currency' => $invoice->currency,
            'exchange_rate' => $invoice->exchange_rate,
            'amount_usd' => Currency::toUsd($depositDue, (string) $invoice->currency, (float) $invoice->exchange_rate),
            'paid_at' => $invoice->invoice_date,
            ...$link,
        ];
    }

    /**
     * @param  array{amount: float, currency: string, exchange_rate: float, amount_usd: float, paid_at: mixed, transaction_type: string|null, cash_request_id: string|null}  $attributes
     */
    private function syncAutoPayment(Invoice $invoice, array $attributes): void
    {
        $auto = $invoice->payments()->where('is_auto', true)->first();

        if ($auto === null) {
            $invoice->payments()->create([
                ...$attributes,
                'entity_id' => $invoice->entity_id,
                'method' => null,
                'is_auto' => true,
                'created_by' => $invoice->created_by,
                'updated_by' => $invoice->updated_by,
            ]);

            return;
        }

        $changed = (float) $auto->amount !== (float) $attributes['amount']
            || $auto->currency !== $attributes['currency']
            || (float) $auto->exchange_rate !== (float) $attributes['exchange_rate']
            || (float) $auto->amount_usd !== (float) $attributes['amount_usd']
            || $auto->paid_at?->format('Y-m-d') !== $attributes['paid_at']?->format('Y-m-d')
            || $auto->transaction_type !== $attributes['transaction_type']
            || $auto->cash_request_id !== $attributes['cash_request_id'];

        if ($changed) {
            $auto->update($attributes);
        }
    }
}

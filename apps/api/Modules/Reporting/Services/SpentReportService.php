<?php

namespace Modules\Reporting\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Modules\Invoices\Models\Invoice;
use Modules\Invoices\Models\InvoicePayment;
use Modules\Payments\Models\CashRequest;
use Modules\Payments\Services\CashClearanceService;

/**
 * Read model for the spent report. Level one pages cash requests with their
 * invoiced/spent aggregates — one SELECT carrying two correlated sums, both
 * driven by the `cash_request_id` FK index, so no join can multiply rows.
 * The roll-up runs three indexed aggregates over the same filter instead of
 * summing the visible page; the detail level reuses the clearance line
 * flattening and only adds the paid amount allocated across lines.
 */
class SpentReportService
{
    public function __construct(private readonly CashClearanceService $clearances) {}

    /**
     * @param  array<string, mixed>  $filters
     */
    public function rows(array $filters, int $perPage, int $page): LengthAwarePaginator
    {
        $invoiceType = $filters['invoice_type'] ?? null;

        return $this->filtered($filters)
            // Cancelled invoices release the budget and never count; the
            // invoice-type scope (sub-reports) narrows both aggregates to
            // the invoices the scope filter admitted.
            ->withSum(
                ['invoices as invoiced_usd' => fn (Builder $query) => $query
                    ->where('status', '!=', Invoice::STATUS_CANCELLED)
                    ->when($invoiceType, fn (Builder $query, string $type) => $query->where('transaction_type', $type))],
                'grand_total_usd',
            )
            ->withSum(
                ['invoicePayments as spent_usd' => fn (Builder $query) => $query->whereHas(
                    'invoice',
                    fn (Builder $invoice) => $invoice->where('status', '!=', Invoice::STATUS_CANCELLED)
                        ->when($invoiceType, fn (Builder $query, string $type) => $query->where('transaction_type', $type)),
                )],
                'amount_usd',
            )
            ->orderByDesc('code')
            ->paginate($perPage, ['*'], 'page', $page);
    }

    /**
     * Whole-filter roll-up for the summary strip: three indexed aggregates
     * over the same filtered request set, never a sum of a page.
     *
     * @param  array<string, mixed>  $filters
     * @return array{requestedUsd: float, invoicedUsd: float, spentUsd: float, remainingUsd: float}
     */
    public function summary(array $filters): array
    {
        $invoiceType = $filters['invoice_type'] ?? null;
        $requestedUsd = round((float) $this->filtered($filters)->sum('total_usd'), 2);

        $invoicedUsd = round((float) Invoice::query()
            ->whereIn('cash_request_id', $this->filtered($filters)->select('id'))
            ->where('status', '!=', Invoice::STATUS_CANCELLED)
            ->when($invoiceType, fn (Builder $query, string $type) => $query->where('transaction_type', $type))
            ->sum('grand_total_usd'), 2);

        $spentUsd = round((float) InvoicePayment::query()
            ->whereIn('cash_request_id', $this->filtered($filters)->select('id'))
            ->whereHas('invoice', fn (Builder $query) => $query
                ->where('status', '!=', Invoice::STATUS_CANCELLED)
                ->when($invoiceType, fn (Builder $query, string $type) => $query->where('transaction_type', $type)))
            ->sum('amount_usd'), 2);

        return [
            'requestedUsd' => $requestedUsd,
            'invoicedUsd' => $invoicedUsd,
            'spentUsd' => $spentUsd,
            'remainingUsd' => round($requestedUsd - $spentUsd, 2),
        ];
    }

    /**
     * Invoice lines behind one request, each invoice's paid amount allocated
     * across its lines by USD share. The last line takes the rounding
     * remainder so the shares add back up to the paid total; a zero
     * subtotal has no meaningful base, so nothing is attributed (the same
     * rule the clearance VAT split follows). An invoice-type scope keeps
     * only the lines of the request's non-cancelled invoices of that type,
     * so the detail matches the scoped aggregates.
     *
     * @return array<int, array<string, mixed>>
     */
    public function lines(CashRequest $cashRequest, ?string $invoiceType = null): array
    {
        $rows = $this->clearances->sourceItems($cashRequest);

        if ($invoiceType !== null && $invoiceType !== '') {
            $invoiceIds = Invoice::query()
                ->where('cash_request_id', $cashRequest->getKey())
                ->where('status', '!=', Invoice::STATUS_CANCELLED)
                ->where('transaction_type', $invoiceType)
                ->pluck('id')
                ->map(static fn ($id): string => (string) $id)
                ->all();

            $rows = array_values(array_filter(
                $rows,
                static fn (array $row): bool => in_array($row['invoiceId'], $invoiceIds, true),
            ));
        }

        if ($rows === []) {
            return [];
        }

        $invoiceIds = array_values(array_unique(array_column($rows, 'invoiceId')));

        $paidByInvoice = InvoicePayment::query()
            ->whereIn('invoice_id', $invoiceIds)
            ->groupBy('invoice_id')
            ->select('invoice_id', DB::raw('SUM(amount_usd) AS paid_usd'))
            ->pluck('paid_usd', 'invoice_id');

        $indexesByInvoice = [];

        foreach ($rows as $index => $row) {
            $indexesByInvoice[$row['invoiceId']][] = $index;
        }

        foreach ($indexesByInvoice as $invoiceId => $indexes) {
            $paid = round((float) ($paidByInvoice[$invoiceId] ?? 0), 2);
            $base = round(array_sum(array_map(
                fn (int $index): float => (float) $rows[$index]['amountUsd'],
                $indexes,
            )), 2);

            $allocated = 0.0;
            $lastPosition = count($indexes) - 1;

            foreach ($indexes as $position => $index) {
                if ($base <= 0) {
                    $share = 0.0;
                } elseif ($position === $lastPosition) {
                    $share = round($paid - $allocated, 2);
                } else {
                    $share = round($paid * (float) $rows[$index]['amountUsd'] / $base, 2);
                    $allocated = round($allocated + $share, 2);
                }

                $rows[$index]['paidUsd'] = $paid;
                $rows[$index]['allocatedPaidUsd'] = $share;
            }
        }

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<CashRequest>
     */
    private function filtered(array $filters): Builder
    {
        $query = CashRequest::query();
        $search = trim((string) ($filters['search'] ?? ''));

        if (! empty($filters['date_from'])) {
            $query->whereDate('request_date', '>=', $filters['date_from']);
        }

        if (! empty($filters['date_to'])) {
            $query->whereDate('request_date', '<=', $filters['date_to']);
        }

        if (! empty($filters['type'])) {
            $query->where('type', $filters['type']);
        }

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['invoice_type'])) {
            // Sub-report scope: only requests drawing on at least one
            // non-cancelled invoice of this transaction type. Cancelled
            // invoices never release the row.
            $query->whereHas('invoices', fn (Builder $invoice) => $invoice
                ->where('status', '!=', Invoice::STATUS_CANCELLED)
                ->where('transaction_type', $filters['invoice_type']));
        }

        if ($search !== '') {
            $query->where(function (Builder $inner) use ($search): void {
                $inner->where('code', 'like', "%{$search}%")
                    ->orWhere('campus', 'like', "%{$search}%")
                    ->orWhere('division', 'like', "%{$search}%")
                    ->orWhere('department', 'like', "%{$search}%")
                    ->orWhere('remark', 'like', "%{$search}%");
            });
        }

        return $query;
    }
}

<?php

namespace Modules\Reporting\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Invoices\Models\Invoice;
use Modules\Payments\Models\CashRequest;

class IndexSpentReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Unlike the branch index requests, the report spans all three cash
     * request types, so `type` is a filter here instead of being injected
     * by the URI. `invoice_type` scopes the report to requests drawing on
     * invoices of one transaction type (the sub-reports).
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'search' => ['sometimes', 'string', 'max:255'],
            'type' => ['sometimes', 'nullable', Rule::in(CashRequest::TYPES)],
            'invoice_type' => ['sometimes', 'nullable', Rule::in(Invoice::TRANSACTION_TYPES)],
            'status' => ['sometimes', 'nullable', Rule::in(CashRequest::STATUSES)],
            'date_from' => ['sometimes', 'nullable', 'date'],
            'date_to' => ['sometimes', 'nullable', 'date', 'after_or_equal:date_from'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ];
    }
}

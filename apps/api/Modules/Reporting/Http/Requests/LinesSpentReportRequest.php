<?php

namespace Modules\Reporting\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Invoices\Models\Invoice;

class LinesSpentReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * The invoice lines behind one cash request, optionally scoped to a
     * single invoice transaction type (the sub-reports show only the
     * lines the scoped aggregates counted).
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'invoice_type' => ['sometimes', 'nullable', Rule::in(Invoice::TRANSACTION_TYPES)],
        ];
    }
}

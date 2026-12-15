<?php

namespace Modules\Invoices\Http\Requests;

use App\Support\Currency;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Invoices\Models\Invoice;

class StoreInvoicePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * The cash link is server-locked to the invoice head: both fields must
     * match `transaction_type` / `cash_request_id` on the route invoice, so a
     * payment can never claim another branch's or another request's cash.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'gt:0'],
            'currency' => ['required', 'string', Rule::in(Currency::CODES)],
            'exchange_rate' => [
                'nullable',
                'required_if:currency,'.Currency::KHR,
                'numeric',
                'gt:0',
            ],
            'paid_at' => ['required', 'date'],
            'method' => ['nullable', 'string', 'max:32'],
            'reference' => ['nullable', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:255'],
            'transaction_type' => [
                'required',
                'string',
                Rule::in(Invoice::TRANSACTION_TYPES),
                function (string $attribute, mixed $value, Closure $fail): void {
                    $invoice = $this->routeInvoice();

                    if ($invoice !== null && $value !== $invoice->transaction_type) {
                        $fail('The transaction type must match the invoice.');
                    }
                },
            ],
            'cash_request_id' => [
                'present',
                'nullable',
                'string',
            ],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            $invoice = $this->routeInvoice();

            if ($invoice !== null
                && $this->input('cash_request_id') !== $invoice->cash_request_id) {
                $validator->errors()->add(
                    'cash_request_id',
                    'The cash request must match the invoice.',
                );
            }
        });
    }

    /**
     * The route invoice may arrive as a bound model or a raw id depending on
     * binding order — resolve it either way so the cash-link locks always run.
     */
    private function routeInvoice(): ?Invoice
    {
        $invoice = $this->route('invoice');

        return $invoice instanceof Invoice ? $invoice : Invoice::find($invoice);
    }
}

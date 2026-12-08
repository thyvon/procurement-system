<?php

namespace Modules\EPurchase\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateEPurchasePeriodRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'period_from' => ['required', 'date'],
            'period_to' => ['required', 'date', 'after_or_equal:period_from'],
            'doc_ref' => ['sometimes', 'string', 'max:255'],
            'requester' => ['sometimes', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'telegram_ids' => ['sometimes', 'nullable', 'array'],
            'telegram_ids.*' => ['integer'],
        ];
    }
}

<?php

namespace Modules\EPurchase\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ShowEPurchasePrRequest extends FormRequest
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
            'ref' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }
}

<?php

namespace Modules\EPurchase\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class IndexEPurchasePosRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * `mine` is a string enum rather than `boolean` because query strings
     * arrive as text and Laravel's boolean rule only accepts real booleans
     * plus "0"/"1" — never "true"/"false".
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'search' => ['sometimes', 'string', 'max:255'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'mine' => ['sometimes', 'in:true,false,1,0'],
        ];
    }
}

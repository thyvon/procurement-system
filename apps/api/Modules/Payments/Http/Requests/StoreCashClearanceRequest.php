<?php

namespace Modules\Payments\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Payments\Http\Requests\Concerns\ValidatesCashClearancePayload;

class StoreCashClearanceRequest extends FormRequest
{
    use ValidatesCashClearancePayload;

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
            ...$this->cashClearanceRules(),
            'cash_request_id' => [
                'required',
                'string',
                Rule::exists('cash_requests', 'id')
                    ->where('entity_id', $this->user()?->entity_id)
                    ->whereNull('deleted_at'),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function cashClearanceData(): array
    {
        return [
            'cash_request_id' => $this->validated('cash_request_id'),
            ...$this->cashClearanceHeaderData(),
        ];
    }
}

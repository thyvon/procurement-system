<?php

namespace Modules\Approvals\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class IndexApprovalFlowsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Query strings carry booleans as "true"/"false"; coerce them before
     * the `boolean` rule runs so GET clients validate cleanly.
     */
    protected function prepareForValidation(): void
    {
        $raw = $this->input('is_active');

        if (is_string($raw) && in_array($raw, ['true', 'false', '1', '0'], true)) {
            $this->merge(['is_active' => filter_var($raw, FILTER_VALIDATE_BOOLEAN)]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'search' => ['sometimes', 'string', 'max:255'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ];
    }
}

<?php

namespace Modules\Payments\Http\Requests\Concerns;

/**
 * Shared cash clearance header rules for Store/Update requests. Line items
 * are sourced from linked invoices and are never accepted from the client.
 */
trait ValidatesCashClearancePayload
{
    /**
     * @return array<string, array<int, mixed>>
     */
    protected function cashClearanceRules(): array
    {
        return [
            'clearance_date' => ['required', 'date'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
        ];
    }

    /**
     * Column-bound payload for the service.
     *
     * @return array<string, mixed>
     */
    public function cashClearanceHeaderData(): array
    {
        return [
            'clearance_date' => $this->validated('clearance_date'),
            'exchange_rate' => $this->validated('exchange_rate'),
        ];
    }
}

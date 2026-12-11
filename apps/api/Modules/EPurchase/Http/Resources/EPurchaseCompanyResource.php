<?php

namespace Modules\EPurchase\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin array<string, mixed>
 */
class EPurchaseCompanyResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'name' => (string) ($this->resource['company_name'] ?? ''),
            'address' => (string) ($this->resource['company_address'] ?? ''),
            'website' => (string) ($this->resource['company_website'] ?? ''),
            'phone' => (string) ($this->resource['company_phone'] ?? ''),
            'email' => (string) ($this->resource['company_email'] ?? ''),
            'vat' => (string) ($this->resource['company_vat'] ?? ''),
        ];
    }
}

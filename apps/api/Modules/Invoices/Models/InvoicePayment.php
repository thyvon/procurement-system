<?php

namespace Modules\Invoices\Models;

use App\Models\User;
use App\Support\Concerns\BelongsToEntity;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Invoices\Database\Factories\InvoicePaymentFactory;
use Modules\Payments\Models\CashRequest;

/**
 * One row of the invoice payment ledger — a deposit, a final payment, or
 * the system-created full-payment row on a Full Payment invoice. Voiding a
 * payment is a soft delete; the invoice's derived paid-ness columns are
 * always recomputed from the surviving rows. The cash link mirrors the
 * invoice head so the spent-total query reads it from the row itself.
 */
#[Fillable([
    'entity_id',
    'invoice_id',
    'amount',
    'currency',
    'exchange_rate',
    'amount_usd',
    'paid_at',
    'method',
    'reference',
    'notes',
    'transaction_type',
    'cash_request_id',
    'is_auto',
    'created_by',
    'updated_by',
])]
class InvoicePayment extends Model
{
    use BelongsToEntity, HasFactory, HasUlids, SoftDeletes;

    protected static function newFactory(): InvoicePaymentFactory
    {
        return InvoicePaymentFactory::new();
    }

    protected function casts(): array
    {
        return [
            'paid_at' => 'date',
            'exchange_rate' => 'decimal:6',
            'amount' => 'decimal:6',
            'amount_usd' => 'decimal:6',
            'is_auto' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<Invoice, $this>
     */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /**
     * @return BelongsTo<CashRequest, $this>
     */
    public function cashRequest(): BelongsTo
    {
        return $this->belongsTo(CashRequest::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

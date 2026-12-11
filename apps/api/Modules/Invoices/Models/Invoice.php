<?php

namespace Modules\Invoices\Models;

use App\Models\User;
use App\Support\Concerns\BelongsToEntity;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Invoices\Database\Factories\InvoiceFactory;

#[Fillable([
    'entity_id',
    'code',
    'type',
    'invoice_number',
    'status',
    'supplier_name',
    'supplier_code',
    'supplier_phone',
    'supplier_address',
    'transaction_type',
    'cash_reference',
    'cash_request_id',
    'payment_term',
    'payment_type',
    'deposit_type',
    'deposit_value',
    'invoice_date',
    'due_date',
    'currency',
    'exchange_rate',
    'subtotal',
    'vat_amount',
    'vat_percent',
    'discount_amount',
    'total',
    'grand_total_usd',
    'paid_amount_usd',
    'payment_status',
    'notes',
    'paid_at',
    'created_by',
    'updated_by',
])]
class Invoice extends Model
{
    use BelongsToEntity, HasFactory, HasUlids, SoftDeletes;

    public const TYPE_DIRECT_PURCHASE = 'direct_purchase';

    public const TYPE_PRO_PURCHASE_INVOICE = 'pro_purchase_invoice';

    public const TYPES = [
        self::TYPE_DIRECT_PURCHASE,
        self::TYPE_PRO_PURCHASE_INVOICE,
    ];

    public const STATUS_DRAFT = 'draft';

    public const STATUS_RECORDED = 'recorded';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_RECORDED,
        self::STATUS_CANCELLED,
    ];

    public const TRANSACTION_TYPE_PETTY_CASH = 'petty_cash';

    public const TRANSACTION_TYPE_ADVANCE = 'advance';

    public const TRANSACTION_TYPE_CREDIT = 'credit';

    public const TRANSACTION_TYPES = [
        self::TRANSACTION_TYPE_PETTY_CASH,
        self::TRANSACTION_TYPE_ADVANCE,
        self::TRANSACTION_TYPE_CREDIT,
    ];

    public const PAYMENT_TERM_NON_CREDIT = 'non_credit';

    public const PAYMENT_TERM_CREDIT_1W = 'credit_1w';

    public const PAYMENT_TERM_CREDIT_2W = 'credit_2w';

    public const PAYMENT_TERM_CREDIT_1M = 'credit_1m';

    public const PAYMENT_TERMS = [
        self::PAYMENT_TERM_NON_CREDIT,
        self::PAYMENT_TERM_CREDIT_1W,
        self::PAYMENT_TERM_CREDIT_2W,
        self::PAYMENT_TERM_CREDIT_1M,
    ];

    public const PAYMENT_TYPE_FULL_PAYMENT = 'full_payment';

    public const PAYMENT_TYPE_DEPOSIT = 'deposit';

    public const PAYMENT_TYPES = [
        self::PAYMENT_TYPE_FULL_PAYMENT,
        self::PAYMENT_TYPE_DEPOSIT,
    ];

    public const DEPOSIT_TYPE_VALUE = 'value';

    public const DEPOSIT_TYPE_PERCENT = 'percent';

    public const DEPOSIT_TYPES = [
        self::DEPOSIT_TYPE_VALUE,
        self::DEPOSIT_TYPE_PERCENT,
    ];

    public const PAYMENT_STATUS_UNPAID = 'unpaid';

    public const PAYMENT_STATUS_PARTIAL = 'partial';

    public const PAYMENT_STATUS_PAID = 'paid';

    public const PAYMENT_STATUSES = [
        self::PAYMENT_STATUS_UNPAID,
        self::PAYMENT_STATUS_PARTIAL,
        self::PAYMENT_STATUS_PAID,
    ];

    protected static function newFactory(): InvoiceFactory
    {
        return InvoiceFactory::new();
    }

    protected function casts(): array
    {
        return [
            'invoice_date' => 'date',
            'due_date' => 'date',
            'exchange_rate' => 'decimal:6',
            'deposit_value' => 'decimal:6',
            'subtotal' => 'decimal:6',
            'vat_amount' => 'decimal:6',
            'vat_percent' => 'decimal:2',
            'discount_amount' => 'decimal:6',
            'total' => 'decimal:6',
            'grand_total_usd' => 'decimal:6',
            'paid_amount_usd' => 'decimal:6',
            'paid_at' => 'datetime',
        ];
    }

    /**
     * The deposit owed on this invoice in its own currency: the entered
     * value, or the entered percent of the invoice total. Null unless the
     * invoice is a Deposit carrying an amount — Full Payment invoices and
     * deposit invoices without an amount have no deposit due.
     */
    public function depositDue(): ?float
    {
        if ($this->payment_type !== self::PAYMENT_TYPE_DEPOSIT || $this->deposit_value === null) {
            return null;
        }

        $value = (float) $this->deposit_value;

        return $this->deposit_type === self::DEPOSIT_TYPE_PERCENT
            ? round(((float) $this->total) * $value / 100, 2)
            : $value;
    }

    /**
     * @return HasMany<InvoiceLine, $this>
     */
    public function lines(): HasMany
    {
        return $this->hasMany(InvoiceLine::class)->orderBy('position');
    }

    /**
     * The payment ledger in chronological order; the derived paid-ness
     * columns on the invoice are recomputed from these rows only.
     *
     * @return HasMany<InvoicePayment, $this>
     */
    public function payments(): HasMany
    {
        return $this->hasMany(InvoicePayment::class)->orderBy('paid_at');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}

<?php

namespace Modules\EPurchase\Models;

use App\Models\User;
use App\Support\Concerns\BelongsToEntity;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;
use Modules\EPurchase\Database\Factories\EPurchasePeriodLedgerFactory;

/**
 * One row of the local period ledger overlaid on the upstream E-Purchase
 * documents: a document row (`line_id` null) carries the PR/PO header
 * period, a line row the period of a single upstream line item. The upstream
 * system has no period concept, so this table is the source of truth for it.
 */
#[Fillable([
    'entity_id',
    'doc_type',
    'doc_id',
    'doc_ref',
    'requester',
    'description',
    'telegram_ids',
    'alerted_at',
    'line_id',
    'period_from',
    'period_to',
    'created_by',
    'updated_by',
])]
class EPurchasePeriodLedger extends Model
{
    use BelongsToEntity, HasFactory, HasUlids, SoftDeletes;

    /**
     * Str::snake() would derive `e_purchase_period_ledgers` from the class
     * name (E and P are separate humps), so the table is stated outright.
     */
    protected $table = 'epurchase_period_ledgers';

    public const DOC_TYPE_PR = 'pr';

    public const DOC_TYPE_PO = 'po';

    protected static function newFactory(): EPurchasePeriodLedgerFactory
    {
        return EPurchasePeriodLedgerFactory::new();
    }

    protected function casts(): array
    {
        return [
            'period_from' => 'date',
            'period_to' => 'date',
            'telegram_ids' => 'array',
            'alerted_at' => 'datetime',
        ];
    }

    /**
     * Whole days until period_to (negative once the period has ended);
     * null when no end date is set. UTC day boundaries, matching the
     * date-only period columns.
     */
    public function daysLeft(): ?int
    {
        if ($this->period_to === null) {
            return null;
        }

        return (int) round(
            ($this->period_to->getTimestamp() - Carbon::today()->getTimestamp()) / 86400
        );
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}

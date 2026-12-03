<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoice_payments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('entity_id')->constrained('entities')->cascadeOnDelete();
            $table->foreignUlid('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->decimal('amount', 18, 2);
            $table->string('currency', 8)->default('USD');
            $table->decimal('exchange_rate', 12, 6)->nullable();
            $table->decimal('amount_usd', 18, 2)->default(0);
            $table->date('paid_at');
            $table->string('method', 32)->nullable();
            $table->string('reference', 64)->nullable();
            $table->string('notes', 255)->nullable();
            $table->boolean('is_auto')->default(false);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->string('payment_type', 16)->default('full_payment')->after('payment_term');
            $table->decimal('paid_amount_usd', 18, 2)->default(0)->after('grand_total_usd');
            $table->string('payment_status', 16)->default('unpaid')->after('paid_amount_usd');
        });

        $this->backfillLedger();
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropColumn(['payment_type', 'paid_amount_usd', 'payment_status']);
        });

        Schema::dropIfExists('invoice_payments');
    }

    /**
     * The ledger becomes the single source of truth for paid-ness: invoices
     * stamped `paid_at` before this migration (the cash-settled set) become
     * Full Payment with one backfilled ledger row so they keep reading as
     * paid; everything else becomes Deposit with a zero balance paid.
     */
    private function backfillLedger(): void
    {
        DB::table('invoices')->whereNull('paid_at')->update(['payment_type' => 'deposit']);

        $stamped = DB::table('invoices')->whereNotNull('paid_at')->get();

        foreach ($stamped as $invoice) {
            DB::table('invoice_payments')->insert([
                'id' => (string) Str::ulid(),
                'entity_id' => $invoice->entity_id,
                'invoice_id' => $invoice->id,
                'amount' => $invoice->total,
                'currency' => $invoice->currency,
                'exchange_rate' => $invoice->exchange_rate,
                'amount_usd' => $invoice->grand_total_usd,
                'paid_at' => $invoice->invoice_date,
                'method' => 'backfill',
                'reference' => $invoice->cash_reference,
                'is_auto' => true,
                'created_by' => $invoice->created_by,
                'updated_by' => $invoice->created_by,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $paidByInvoice = DB::table('invoice_payments')
            ->whereNull('deleted_at')
            ->select('invoice_id', DB::raw('SUM(amount_usd) AS paid_usd'))
            ->groupBy('invoice_id')
            ->pluck('paid_usd', 'invoice_id');

        foreach (DB::table('invoices')->get() as $invoice) {
            $paid = round((float) ($paidByInvoice[$invoice->id] ?? 0), 2);
            $balance = round((float) $invoice->grand_total_usd - $paid, 2);

            DB::table('invoices')->where('id', $invoice->id)->update([
                'paid_amount_usd' => $paid,
                'payment_status' => match (true) {
                    $balance <= 0 => 'paid',
                    $paid <= 0 => 'unpaid',
                    default => 'partial',
                },
            ]);
        }
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoice_payments', function (Blueprint $table) {
            $table->string('transaction_type', 32)->nullable()->after('notes');
            $table->foreignUlid('cash_request_id')->nullable()->after('transaction_type')
                ->constrained('cash_requests')->nullOnDelete();
        });

        $this->backfillFromInvoiceHead();
    }

    public function down(): void
    {
        Schema::table('invoice_payments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cash_request_id');
            $table->dropColumn('transaction_type');
        });
    }

    /**
     * Every ledger row mirrors the cash link stamped on its invoice head, so
     * the spent-total query can read it directly from the payment row.
     */
    private function backfillFromInvoiceHead(): void
    {
        $links = DB::table('invoices')
            ->select('id', 'transaction_type', 'cash_request_id')
            ->get();

        foreach ($links as $invoice) {
            DB::table('invoice_payments')
                ->where('invoice_id', $invoice->id)
                ->update([
                    'transaction_type' => $invoice->transaction_type,
                    'cash_request_id' => $invoice->cash_request_id,
                ]);
        }
    }
};

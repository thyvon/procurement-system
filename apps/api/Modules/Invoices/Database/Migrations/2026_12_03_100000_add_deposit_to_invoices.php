<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            // How the deposit was entered: as a fixed value or as a percent
            // of the invoice total; `deposit_value` stores the raw number
            // (300.00 or 30.00) so the form can re-display it as entered.
            $table->string('deposit_type', 8)->nullable()->after('payment_type');
            $table->decimal('deposit_value', 18, 2)->nullable()->after('deposit_type');
        });
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropColumn(['deposit_type', 'deposit_value']);
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cash_requests', function (Blueprint $table) {
            $table->decimal('total_usd', 18, 6)->default(0)->change();
        });

        Schema::table('cash_request_lines', function (Blueprint $table) {
            $table->decimal('amount', 18, 6)->default(0)->change();
            $table->decimal('amount_usd', 18, 6)->default(0)->change();
        });

        Schema::table('cash_clearances', function (Blueprint $table) {
            $table->decimal('total_usd', 18, 6)->default(0)->change();
            $table->decimal('request_amount_usd', 18, 6)->default(0)->change();
            $table->decimal('balance_usd', 18, 6)->default(0)->change();
        });

        Schema::table('cash_clearance_lines', function (Blueprint $table) {
            $table->decimal('unit_price_usd', 18, 6)->default(0)->change();
            $table->decimal('discount_usd', 18, 6)->default(0)->change();
            $table->decimal('vat_usd', 18, 6)->default(0)->change();
            $table->decimal('amount_usd', 18, 6)->default(0)->change();
        });

        Schema::table('advance_liquidations', function (Blueprint $table) {
            $table->decimal('total_actual_expense_usd', 18, 6)->default(0)->change();
            $table->decimal('total_cash_advance_usd', 18, 6)->default(0)->change();
            $table->decimal('remaining_cash_usd', 18, 6)->default(0)->change();
        });

        Schema::table('advance_liquidation_lines', function (Blueprint $table) {
            $table->decimal('amount', 18, 6)->default(0)->change();
            $table->decimal('amount_usd', 18, 6)->default(0)->change();
        });
    }

    public function down(): void
    {
        Schema::table('cash_requests', function (Blueprint $table) {
            $table->decimal('total_usd', 18, 2)->default(0)->change();
        });

        Schema::table('cash_request_lines', function (Blueprint $table) {
            $table->decimal('amount', 18, 2)->default(0)->change();
            $table->decimal('amount_usd', 18, 2)->default(0)->change();
        });

        Schema::table('cash_clearances', function (Blueprint $table) {
            $table->decimal('total_usd', 18, 2)->default(0)->change();
            $table->decimal('request_amount_usd', 18, 2)->default(0)->change();
            $table->decimal('balance_usd', 18, 2)->default(0)->change();
        });

        Schema::table('cash_clearance_lines', function (Blueprint $table) {
            $table->decimal('unit_price_usd', 18, 2)->default(0)->change();
            $table->decimal('discount_usd', 18, 2)->default(0)->change();
            $table->decimal('vat_usd', 18, 2)->default(0)->change();
            $table->decimal('amount_usd', 18, 2)->default(0)->change();
        });

        Schema::table('advance_liquidations', function (Blueprint $table) {
            $table->decimal('total_actual_expense_usd', 18, 2)->default(0)->change();
            $table->decimal('total_cash_advance_usd', 18, 2)->default(0)->change();
            $table->decimal('remaining_cash_usd', 18, 2)->default(0)->change();
        });

        Schema::table('advance_liquidation_lines', function (Blueprint $table) {
            $table->decimal('amount', 18, 2)->default(0)->change();
            $table->decimal('amount_usd', 18, 2)->default(0)->change();
        });
    }
};

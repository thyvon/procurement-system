<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->decimal('subtotal', 18, 6)->default(0)->change();
            $table->decimal('vat_amount', 18, 6)->default(0)->change();
            $table->decimal('discount_amount', 18, 6)->default(0)->change();
            $table->decimal('total', 18, 6)->default(0)->change();
            $table->decimal('grand_total_usd', 18, 6)->default(0)->change();
            $table->decimal('deposit_value', 18, 6)->nullable()->change();
            $table->decimal('paid_amount_usd', 18, 6)->default(0)->change();
        });

        Schema::table('invoice_lines', function (Blueprint $table) {
            $table->decimal('unit_price', 18, 6)->default(0)->change();
            $table->decimal('discount', 18, 6)->default(0)->change();
            $table->decimal('line_total', 18, 6)->default(0)->change();
            $table->decimal('grand_total_usd', 18, 6)->default(0)->change();
        });

        Schema::table('invoice_payments', function (Blueprint $table) {
            $table->decimal('amount', 18, 6)->change();
            $table->decimal('amount_usd', 18, 6)->default(0)->change();
        });
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->decimal('subtotal', 18, 2)->default(0)->change();
            $table->decimal('vat_amount', 18, 2)->default(0)->change();
            $table->decimal('discount_amount', 18, 2)->default(0)->change();
            $table->decimal('total', 18, 2)->default(0)->change();
            $table->decimal('grand_total_usd', 18, 2)->default(0)->change();
            $table->decimal('deposit_value', 18, 2)->nullable()->change();
            $table->decimal('paid_amount_usd', 18, 2)->default(0)->change();
        });

        Schema::table('invoice_lines', function (Blueprint $table) {
            $table->decimal('unit_price', 18, 2)->default(0)->change();
            $table->decimal('discount', 18, 2)->default(0)->change();
            $table->decimal('line_total', 18, 2)->default(0)->change();
            $table->decimal('grand_total_usd', 18, 2)->default(0)->change();
        });

        Schema::table('invoice_payments', function (Blueprint $table) {
            $table->decimal('amount', 18, 2)->change();
            $table->decimal('amount_usd', 18, 2)->default(0)->change();
        });
    }
};

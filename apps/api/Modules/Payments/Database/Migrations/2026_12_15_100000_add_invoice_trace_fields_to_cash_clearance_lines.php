<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cash_clearance_lines', function (Blueprint $table) {
            $table->string('invoice_number', 64)->nullable()->after('invoice_date');
            $table->string('po_ref', 64)->nullable()->after('pr_ref');
            $table->string('item_code', 64)->nullable()->after('po_ref');
        });
    }

    public function down(): void
    {
        Schema::table('cash_clearance_lines', function (Blueprint $table) {
            $table->dropColumn(['invoice_number', 'po_ref', 'item_code']);
        });
    }
};

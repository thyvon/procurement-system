<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('evaluations', function (Blueprint $table) {
            $table->decimal('awarded_total', 18, 6)->default(0)->change();
        });

        Schema::table('evaluation_quotations', function (Blueprint $table) {
            $table->decimal('discount', 18, 6)->default(0)->change();
            $table->decimal('vat', 18, 6)->default(0)->change();
            $table->decimal('subtotal', 18, 6)->default(0)->change();
            $table->decimal('grand_total', 18, 6)->default(0)->change();
        });
    }

    public function down(): void
    {
        Schema::table('evaluations', function (Blueprint $table) {
            $table->decimal('awarded_total', 18, 2)->default(0)->change();
        });

        Schema::table('evaluation_quotations', function (Blueprint $table) {
            $table->decimal('discount', 18, 2)->default(0)->change();
            $table->decimal('vat', 18, 2)->default(0)->change();
            $table->decimal('subtotal', 18, 2)->default(0)->change();
            $table->decimal('grand_total', 18, 2)->default(0)->change();
        });
    }
};

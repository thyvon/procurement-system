<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('approval_flows', function (Blueprint $table) {
            $table->decimal('min_amount', 18, 6)->default(0)->change();
            $table->decimal('max_amount', 18, 6)->nullable()->change();
        });

        Schema::table('toca_entries', function (Blueprint $table) {
            $table->decimal('min_amount', 18, 6)->default(0)->change();
            $table->decimal('max_amount', 18, 6)->nullable()->change();
        });

        Schema::table('approval_requests', function (Blueprint $table) {
            $table->decimal('amount_snapshot', 18, 6)->default(0)->change();
        });
    }

    public function down(): void
    {
        Schema::table('approval_flows', function (Blueprint $table) {
            $table->decimal('min_amount', 18, 2)->default(0)->change();
            $table->decimal('max_amount', 18, 2)->nullable()->change();
        });

        Schema::table('toca_entries', function (Blueprint $table) {
            $table->decimal('min_amount', 18, 2)->default(0)->change();
            $table->decimal('max_amount', 18, 2)->nullable()->change();
        });

        Schema::table('approval_requests', function (Blueprint $table) {
            $table->decimal('amount_snapshot', 18, 2)->default(0)->change();
        });
    }
};

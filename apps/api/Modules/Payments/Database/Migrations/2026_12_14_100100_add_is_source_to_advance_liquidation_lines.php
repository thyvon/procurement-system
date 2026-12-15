<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('advance_liquidation_lines', function (Blueprint $table) {
            $table->boolean('is_source')->default(false)->after('amount_usd');
        });
    }

    public function down(): void
    {
        Schema::table('advance_liquidation_lines', function (Blueprint $table) {
            $table->dropColumn('is_source');
        });
    }
};

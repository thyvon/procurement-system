<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            // Default listing: entity scope + ORDER BY updated_at DESC.
            $table->index(['entity_id', 'updated_at']);
        });
    }

    public function down(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->dropIndex(['entity_id', 'updated_at']);
        });
    }
};

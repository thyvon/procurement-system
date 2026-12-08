<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->timestamp('alerted_at')->nullable()->after('telegram_ids');
        });
    }

    public function down(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->dropColumn('alerted_at');
        });
    }
};

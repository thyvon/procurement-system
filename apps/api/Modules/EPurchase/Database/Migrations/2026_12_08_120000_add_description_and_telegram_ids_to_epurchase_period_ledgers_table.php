<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->text('description')->nullable()->after('doc_ref');
            $table->json('telegram_ids')->nullable()->after('description');
        });
    }

    public function down(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->dropColumn(['description', 'telegram_ids']);
        });
    }
};

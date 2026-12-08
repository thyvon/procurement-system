<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->string('doc_ref')->nullable()->after('doc_id');
        });
    }

    public function down(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->dropColumn('doc_ref');
        });
    }
};

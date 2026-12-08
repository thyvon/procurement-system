<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->string('requester')->nullable()->after('doc_ref');
        });
    }

    public function down(): void
    {
        Schema::table('epurchase_period_ledgers', function (Blueprint $table) {
            $table->dropColumn('requester');
        });
    }
};

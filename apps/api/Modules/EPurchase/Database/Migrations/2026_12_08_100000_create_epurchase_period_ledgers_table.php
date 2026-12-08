<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('epurchase_period_ledgers', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('entity_id')->constrained('entities')->cascadeOnDelete();
            $table->string('doc_type', 8);
            $table->unsignedBigInteger('doc_id');
            $table->unsignedBigInteger('line_id')->nullable();
            $table->date('period_from');
            $table->date('period_to');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['entity_id', 'doc_type', 'doc_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('epurchase_period_ledgers');
    }
};

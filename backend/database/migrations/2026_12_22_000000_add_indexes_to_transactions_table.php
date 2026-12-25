<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Add composite indexes to speed up store-scoped transaction filtering and summaries.
 */
return new class extends Migration
{
    /**
     * Run the migration.
     */
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->index(['id_store', 'transaction_date'], 'transactions_store_date_idx');
            $table->index(['id_store', 'payment_method', 'transaction_date'], 'transactions_store_method_date_idx');
        });
    }

    /**
     * Reverse the migration.
     */
    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropIndex('transactions_store_date_idx');
            $table->dropIndex('transactions_store_method_date_idx');
        });
    }
};

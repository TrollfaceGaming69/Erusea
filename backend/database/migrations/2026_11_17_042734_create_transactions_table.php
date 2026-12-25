<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Create the transactions table.
 */
return new class extends Migration
{
    /**
     * Run the migration.
     */
    public function up(): void
    {
        Schema::create('transactions', function (Blueprint $table) {
            $table->id('id_transaction');
            $table->unsignedBigInteger('id_store');
            $table->string('transaction_code', 6);
            $table->foreign('id_store')->references('id_store')->on('stores')->onDelete('cascade');
            $table->unique(['id_store', 'transaction_code']);
            $table->unsignedBigInteger('id_employee')->nullable();
            $table->foreign('id_employee')->references('id_employee')->on('employees')->onDelete('set null');
            $table->dateTime('transaction_date');
            $table->decimal('subtotal', 15, 2);
            $table->decimal('tax', 15, 2);
            $table->decimal('total_price', 15, 2);
            $table->string('payment_method');
            $table->string('status')->default('Complete');
            $table->string('cashier_name');
            $table->timestamps();
        });
    }

    /**
     * Reverse the migration.
     */
    public function down(): void
    {
        Schema::dropIfExists('transactions');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * One row per day an employee works. A day without a row is a day off,
     * so a new employee starts with every day off.
     */
    public function up(): void
    {
        Schema::create('employee_shifts', function (Blueprint $table) {
            $table->id('id_shift');
            $table->unsignedBigInteger('id_employee');
            $table->foreign('id_employee')->references('id_employee')->on('employees')->onDelete('cascade');
            $table->string('day', 10);
            $table->time('start_time');
            $table->time('end_time');
            $table->timestamps();
            $table->unique(['id_employee', 'day']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_shifts');
    }
};

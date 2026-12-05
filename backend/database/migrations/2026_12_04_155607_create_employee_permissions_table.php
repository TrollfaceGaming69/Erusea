<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * One row per permission an admin has granted an employee. A new employee
     * starts with none.
     */
    public function up(): void
    {
        Schema::create('employee_permissions', function (Blueprint $table) {
            $table->id('id_permission');
            $table->unsignedBigInteger('id_employee');
            $table->foreign('id_employee')->references('id_employee')->on('employees')->onDelete('cascade');
            $table->string('permission', 50);
            $table->timestamps();
            $table->unique(['id_employee', 'permission']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_permissions');
    }
};

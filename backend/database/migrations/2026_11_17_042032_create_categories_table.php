<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('categories', function (Blueprint $table) {
            $table->id('id_cat');
            $table->unsignedBigInteger('id_store');
            $table->foreign('id_store')->references('id_store')->on('stores')->onDelete('cascade');
            $table->string('category_name');
            $table->string('unit', 50);
            $table->string('img_url')->nullable();
            $table->string('img_file_id')->nullable();
            $table->text('desc')->nullable();
            $table->timestamps();

            $table->unique(['id_store', 'category_name']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('categories');
    }
};

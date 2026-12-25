<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Remove the unused employee permissions and their existing grants.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('employee_permissions')
            ->whereIn('permission', ['View Finance', 'Manage Employees'])
            ->delete();
    }

    public function down(): void
    {
        // Removed grants cannot be restored.
    }
};

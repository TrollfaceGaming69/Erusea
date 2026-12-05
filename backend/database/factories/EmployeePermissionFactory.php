<?php

namespace Database\Factories;

use App\Enums\Permission;
use App\Models\Employee;
use App\Models\EmployeePermission;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EmployeePermission>
 */
class EmployeePermissionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_employee' => Employee::factory(),
            'permission' => Permission::ManageTransaction,
        ];
    }
}

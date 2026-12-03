<?php

namespace Database\Factories;

use App\Enums\EmployeeRole;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Employee>
 */
class EmployeeFactory extends Factory
{
    /**
     * Define the model's default state: an approved user the admin hasn't
     * given a role or phone number yet.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_user' => User::factory()->approved(),
            'role' => null,
            'phone_num' => null,
        ];
    }

    /**
     * Indicate that the admin has given the employee a role.
     */
    public function withRole(EmployeeRole $role = EmployeeRole::Cashier): static
    {
        return $this->state(fn (array $attributes) => [
            'role' => $role,
        ]);
    }
}

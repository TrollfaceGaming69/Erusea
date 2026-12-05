<?php

namespace Database\Factories;

use App\Enums\Weekday;
use App\Models\Employee;
use App\Models\EmployeeShift;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EmployeeShift>
 */
class EmployeeShiftFactory extends Factory
{
    /**
     * Define the model's default state: a Monday morning shift.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_employee' => Employee::factory(),
            'day' => Weekday::Monday,
            'start_time' => '08:00',
            'end_time' => '16:00',
        ];
    }
}

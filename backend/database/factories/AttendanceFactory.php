<?php

namespace Database\Factories;

use App\Enums\AttendanceStatus;
use App\Models\Attendance;
use App\Models\Employee;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Attendance>
 */
class AttendanceFactory extends Factory
{
    /**
     * Define the model's default state: on time on a past day.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_employee' => Employee::factory(),
            'date' => now(config('app.attendance_timezone'))->subDay()->format('Y-m-d'),
            'check_in' => '08:00',
            'check_out' => '16:00',
            'status' => AttendanceStatus::Present,
        ];
    }

    /**
     * Indicate that the employee checked in after their shift started.
     */
    public function late(string $checkIn = '08:20'): static
    {
        return $this->state(fn (array $attributes) => [
            'check_in' => $checkIn,
            'status' => AttendanceStatus::Late,
        ]);
    }
}

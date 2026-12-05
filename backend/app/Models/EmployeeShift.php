<?php

namespace App\Models;

use App\Enums\Weekday;
use Database\Factories\EmployeeShiftFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A day an employee is scheduled to work, with start and end times in the
 * store's local time ("HH:MM"). A day without a shift is a day off.
 */
#[Table(key: 'id_shift')]
#[Fillable(['id_employee', 'day', 'start_time', 'end_time'])]
class EmployeeShift extends Model
{
    /** @use HasFactory<EmployeeShiftFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'day' => Weekday::class,
        ];
    }

    /**
     * The employee this shift belongs to.
     *
     * @return BelongsTo<Employee, $this>
     */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'id_employee', 'id_employee');
    }

    /**
     * The start time as "HH:MM". Databases may return "HH:MM:SS".
     */
    public function startTime(): string
    {
        return substr((string) $this->start_time, 0, 5);
    }

    /**
     * The end time as "HH:MM".
     */
    public function endTime(): string
    {
        return substr((string) $this->end_time, 0, 5);
    }
}

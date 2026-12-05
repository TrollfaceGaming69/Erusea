<?php

namespace App\Models;

use App\Enums\AttendanceStatus;
use Database\Factories\AttendanceFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One employee's attendance on one day, in the store's local time. The date
 * is stored as "YYYY-MM-DD" and the times as "HH:MM".
 */
#[Table(key: 'id_attendance')]
#[Fillable(['id_employee', 'date', 'check_in', 'check_out', 'status'])]
class Attendance extends Model
{
    /** @use HasFactory<AttendanceFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * The date and times stay plain strings, so they are saved exactly as
     * "YYYY-MM-DD" and "HH:MM" in both MySQL and SQLite.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => AttendanceStatus::class,
        ];
    }

    /**
     * The employee this record belongs to.
     *
     * @return BelongsTo<Employee, $this>
     */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'id_employee', 'id_employee');
    }

    /**
     * The date as "YYYY-MM-DD".
     */
    public function dateString(): string
    {
        return substr((string) $this->date, 0, 10);
    }

    /**
     * The check-in time as "HH:MM", or null if the employee didn't come in.
     */
    public function checkInTime(): ?string
    {
        return $this->check_in === null ? null : substr((string) $this->check_in, 0, 5);
    }

    /**
     * The check-out time as "HH:MM", or null if not recorded yet.
     */
    public function checkOutTime(): ?string
    {
        return $this->check_out === null ? null : substr((string) $this->check_out, 0, 5);
    }
}

<?php

namespace App\Models;

use App\Enums\AttendanceStatus;
use App\Enums\EmployeeRole;
use App\Enums\Permission;
use App\Enums\Weekday;
use Carbon\CarbonImmutable;
use Database\Factories\EmployeeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\UniqueConstraintViolationException;

/**
 * The job details of an approved user. The name, email and store come from
 * the linked user instead of being copied here. Shifts, permissions and
 * attendance are stored in their own tables.
 */
#[Table(key: 'id_employee')]
#[Fillable(['id_user', 'role', 'phone_num'])]
class Employee extends Model
{
    /** @use HasFactory<EmployeeFactory> */
    use HasFactory;

    /**
     * How many past days the attendance history covers.
     */
    public const ATTENDANCE_HISTORY_DAYS = 30;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'role' => EmployeeRole::class,
        ];
    }

    /**
     * The user this employee record belongs to.
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'id_user', 'id_user');
    }

    /**
     * The days the employee is scheduled to work.
     *
     * @return HasMany<EmployeeShift, $this>
     */
    public function shifts(): HasMany
    {
        return $this->hasMany(EmployeeShift::class, 'id_employee', 'id_employee');
    }

    /**
     * The permissions the admin has granted the employee.
     *
     * @return HasMany<EmployeePermission, $this>
     */
    public function permissions(): HasMany
    {
        return $this->hasMany(EmployeePermission::class, 'id_employee', 'id_employee');
    }

    /**
     * The days the employee checked in.
     *
     * @return HasMany<Attendance, $this>
     */
    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class, 'id_employee', 'id_employee');
    }

    /**
     * Get the current time in the store's local time zone.
     */
    public static function localNow(): CarbonImmutable
    {
        return CarbonImmutable::now(config('app.attendance_timezone'));
    }

    /**
     * Get the first day the attendance history covers, as "YYYY-MM-DD".
     */
    public static function attendanceHistoryStart(): string
    {
        return self::localNow()->subDays(self::ATTENDANCE_HISTORY_DAYS)->format('Y-m-d');
    }

    /**
     * Record that the employee came in today, the first time it happens.
     *
     * Checking in after the day's shift has started counts as Late. Any other
     * check-in, including on a day off, counts as Present. If two requests
     * arrive together, the unique index keeps one record and the other is
     * ignored.
     */
    public function recordCheckIn(): void
    {
        $now = self::localNow();
        $today = $now->format('Y-m-d');

        if ($this->attendances()->where('date', $today)->exists()) {
            return;
        }

        $checkIn = $now->format('H:i');
        $shift = $this->shifts()->where('day', $now->format('l'))->first();
        $isLate = $shift !== null && $checkIn > $shift->startTime();

        try {
            $this->attendances()->create([
                'date' => $today,
                'check_in' => $checkIn,
                'status' => $isLate ? AttendanceStatus::Late : AttendanceStatus::Present,
            ]);
        } catch (UniqueConstraintViolationException) {
            // Another request recorded today's check-in a moment earlier
        }
    }

    /**
     * Record that the employee left, on today's attendance record.
     */
    public function recordCheckOut(): void
    {
        $now = self::localNow();

        $this->attendances()
            ->where('date', $now->format('Y-m-d'))
            ->update(['check_out' => $now->format('H:i')]);
    }

    /**
     * Get the attendance of the last ATTENDANCE_HISTORY_DAYS days, newest first.
     *
     * Days the employee checked in come from the attendance table. A past day
     * the employee was scheduled to work but didn't check in counts as Absent.
     * A scheduled day only counts from the day after it was added to the
     * schedule, so adding a shift doesn't mark earlier days as missed.
     *
     * @return list<array{date: string, check_in: ?string, check_out: ?string, status: string}>
     */
    public function attendanceHistory(): array
    {
        $today = self::localNow()->startOfDay();
        $historyStart = $today->subDays(self::ATTENDANCE_HISTORY_DAYS);

        $history = [];
        foreach ($this->attendances as $attendance) {
            if ($attendance->dateString() >= $historyStart->format('Y-m-d')) {
                $history[$attendance->dateString()] = [
                    'date' => $attendance->dateString(),
                    'check_in' => $attendance->checkInTime(),
                    'check_out' => $attendance->checkOutTime(),
                    'status' => $attendance->status->value,
                ];
            }
        }

        foreach ($this->shifts as $shift) {
            $firstScheduledDay = CarbonImmutable::parse($shift->created_at)
                ->setTimezone(config('app.attendance_timezone'))
                ->startOfDay()
                ->addDay();
            $day = $firstScheduledDay->greaterThan($historyStart) ? $firstScheduledDay : $historyStart;

            for (; $day->lessThan($today); $day = $day->addDay()) {
                $date = $day->format('Y-m-d');

                if ($day->format('l') === $shift->day->value && ! isset($history[$date])) {
                    $history[$date] = [
                        'date' => $date,
                        'check_in' => null,
                        'check_out' => null,
                        'status' => AttendanceStatus::Absent->value,
                    ];
                }
            }
        }

        krsort($history);

        return array_values($history);
    }

    /**
     * Get the shifts in weekday order, Monday first.
     *
     * @return list<array{day: string, start_time: string, end_time: string}>
     */
    public function orderedShifts(): array
    {
        $weekdayOrder = array_flip(array_column(Weekday::cases(), 'value'));

        return $this->shifts
            ->sortBy(fn (EmployeeShift $shift): int => $weekdayOrder[$shift->day->value])
            ->map(fn (EmployeeShift $shift): array => [
                'day' => $shift->day->value,
                'start_time' => $shift->startTime(),
                'end_time' => $shift->endTime(),
            ])
            ->values()
            ->all();
    }

    /**
     * Get the granted permissions in the order the overlay lists them.
     *
     * @return list<string>
     */
    public function orderedPermissions(): array
    {
        $granted = $this->permissions->map(fn (EmployeePermission $permission): string => $permission->permission->value)->all();

        return array_values(array_filter(
            array_column(Permission::cases(), 'value'),
            fn (string $permission): bool => in_array($permission, $granted, true),
        ));
    }
}

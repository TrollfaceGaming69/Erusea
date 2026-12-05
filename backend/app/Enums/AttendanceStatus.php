<?php

namespace App\Enums;

/**
 * How an employee's attendance on one day is recorded. The values match the
 * statuses the Manage Employee overlay's Attendance tab shows.
 */
enum AttendanceStatus: string
{
    case Present = 'present';
    case Late = 'late';
    case Absent = 'absent';
}

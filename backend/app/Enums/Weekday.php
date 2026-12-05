<?php

namespace App\Enums;

/**
 * The days an employee can be scheduled to work, Monday first. The values
 * match the day names the Manage Employee overlay shows.
 */
enum Weekday: string
{
    case Monday = 'Monday';
    case Tuesday = 'Tuesday';
    case Wednesday = 'Wednesday';
    case Thursday = 'Thursday';
    case Friday = 'Friday';
    case Saturday = 'Saturday';
    case Sunday = 'Sunday';
}

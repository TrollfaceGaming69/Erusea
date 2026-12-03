<?php

namespace App\Enums;

/**
 * Whether the store's admin has accepted a user who registered with the
 * store code. Only approved users can log in and have an employee record.
 */
enum UserStatus: string
{
    case Pending = 'pending';
    case Approved = 'approved';
}

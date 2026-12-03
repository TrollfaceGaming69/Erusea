<?php

namespace App\Enums;

/**
 * The roles an admin can give an employee. The values must match the role
 * options in frontend/src/components/overlays/ManageEmployee.tsx.
 */
enum EmployeeRole: string
{
    case Cashier = 'Cashier';
    case StockKeeper = 'Stock Keeper';
    case Manager = 'Manager';
}

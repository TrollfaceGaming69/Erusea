<?php

namespace App\Enums;

/**
 * What an admin can allow an employee to do. The values must match the
 * permission options in frontend/src/components/overlays/ManageEmployee.tsx.
 */
enum Permission: string
{
    case ManageTransaction = 'Manage Transaction';
    case ManageInventory = 'Manage Inventory';
    case ViewFinance = 'View Finance';
    case ManageEmployees = 'Manage Employees';
}

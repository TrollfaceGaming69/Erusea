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

    /**
     * Get the action name used in permission-denied messages.
     */
    public function action(): string
    {
        return match ($this) {
            self::ManageTransaction => 'manage transactions',
            self::ManageInventory => 'manage inventory',
        };
    }
}

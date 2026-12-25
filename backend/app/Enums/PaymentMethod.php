<?php

namespace App\Enums;

/**
 * The payment methods accepted when a sale is completed.
 */
enum PaymentMethod: string
{
    case Cash = 'cash';
    case Debit = 'debit';
}

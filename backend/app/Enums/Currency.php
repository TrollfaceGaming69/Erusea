<?php

namespace App\Enums;

/**
 * The currencies a store can accept. The values must match the options in
 * frontend/src/pages/StoreCreation.tsx.
 */
enum Currency: string
{
    case Usd = 'USD';
    case Idr = 'IDR';
}

<?php

namespace App\Enums;

/**
 * The store types an admin can pick when creating a store. The values must
 * match the options in frontend/src/pages/StoreCreation.tsx.
 */
enum StoreCategory: string
{
    case Grocery = 'Grocery';
    case Beverages = 'Beverages';
    case Food = 'Food';
    case Hardware = 'Hardware';
    case Electronics = 'Electronics';
    case Bakery = 'Bakery';
    case Pharmacy = 'Pharmacy';
    case Clothing = 'Clothing';
    case Stationery = 'Stationery';
    case Other = 'Other';
}

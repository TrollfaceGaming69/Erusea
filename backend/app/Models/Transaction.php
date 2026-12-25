<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use Database\Factories\TransactionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A completed sale made by an employee for a store. Cashier and item names
 * are copied into the transaction so the receipt remains readable later.
 */
#[Table(key: 'id_transaction')]
#[Fillable([
    'id_store',
    'id_employee',
    'transaction_code',
    'transaction_date',
    'subtotal',
    'tax',
    'total_price',
    'payment_method',
    'status',
    'cashier_name',
])]
class Transaction extends Model
{
    /** @use HasFactory<TransactionFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'transaction_date' => 'datetime',
            'subtotal' => 'decimal:2',
            'tax' => 'decimal:2',
            'total_price' => 'decimal:2',
            'payment_method' => PaymentMethod::class,
        ];
    }

    /**
     * The store that owns this sale.
     *
     * @return BelongsTo<Store, $this>
     */
    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'id_store', 'id_store');
    }

    /**
     * The employee who completed this sale, if the employee still exists.
     *
     * @return BelongsTo<Employee, $this>
     */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'id_employee', 'id_employee');
    }

    /**
     * The item rows saved for this sale.
     *
     * @return HasMany<TransactionDetail, $this>
     */
    public function details(): HasMany
    {
        return $this->hasMany(TransactionDetail::class, 'id_transaction', 'id_transaction');
    }
}

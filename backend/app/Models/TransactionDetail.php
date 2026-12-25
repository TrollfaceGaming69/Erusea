<?php

namespace App\Models;

use Database\Factories\TransactionDetailFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A snapshot of one product line in a sale. The linked product detail may be
 * deleted later; the copied product name, unit and prices remain available.
 */
#[Table(key: 'id_trans_detail')]
#[Fillable([
    'id_transaction',
    'id_pro_detail',
    'product_name',
    'measurement_unit',
    'amount',
    'unit_price',
    'subtotal',
])]
class TransactionDetail extends Model
{
    /** @use HasFactory<TransactionDetailFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'unit_price' => 'decimal:2',
            'subtotal' => 'decimal:2',
        ];
    }

    /**
     * The sale this item belongs to.
     *
     * @return BelongsTo<Transaction, $this>
     */
    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class, 'id_transaction', 'id_transaction');
    }

    /**
     * The current product detail relation, which resolves to null after deletion.
     *
     * @return BelongsTo<ProductDetail, $this>
     */
    public function productDetail(): BelongsTo
    {
        return $this->belongsTo(ProductDetail::class, 'id_pro_detail', 'id_pro_detail');
    }
}

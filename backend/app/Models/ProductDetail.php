<?php

namespace App\Models;

use Database\Factories\ProductDetailFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The price, stock and unit of a product. Each product has exactly one of
 * these rows, and transaction details link to it. The price is read as a
 * string with two decimals, such as "45000.00".
 */
#[Table(key: 'id_pro_detail')]
#[Fillable(['id_product', 'price', 'stock', 'measurement_unit'])]
class ProductDetail extends Model
{
    /** @use HasFactory<ProductDetailFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'stock' => 'integer',
        ];
    }

    /**
     * The product these details belong to.
     *
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'id_product', 'id_product');
    }
}

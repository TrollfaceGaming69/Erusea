<?php

namespace App\Models;

use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * A product a store sells. Its price, stock and unit are kept in its one
 * ProductDetail row, which transactions link to. "img_url" is the image's
 * ImageKit URL and "img_file_id" the ImageKit file ID used to delete it.
 */
#[Table(key: 'id_product')]
#[Fillable(['id_store', 'id_cat', 'product_name', 'desc', 'img_url', 'img_file_id'])]
class Product extends Model
{
    /** @use HasFactory<ProductFactory> */
    use HasFactory;

    /**
     * The store that sells the product.
     *
     * @return BelongsTo<Store, $this>
     */
    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'id_store', 'id_store');
    }

    /**
     * The category the product is listed under.
     *
     * @return BelongsTo<Category, $this>
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'id_cat', 'id_cat');
    }

    /**
     * The product's price, stock and unit.
     *
     * @return HasOne<ProductDetail, $this>
     */
    public function detail(): HasOne
    {
        return $this->hasOne(ProductDetail::class, 'id_product', 'id_product');
    }
}

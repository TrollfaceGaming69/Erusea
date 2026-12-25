<?php

namespace App\Models;

use Database\Factories\CategoryFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A group of products in a store, such as "Bakery". Its name is unique
 * within the store, and "unit" is the unit its products are usually sold
 * in. "img_url" is the image's ImageKit URL and "img_file_id" the ImageKit
 * file ID used to delete it. Deleting a category deletes its products.
 */
#[Table(key: 'id_cat')]
#[Fillable(['id_store', 'category_name', 'unit', 'img_url', 'img_file_id', 'desc'])]
class Category extends Model
{
    /** @use HasFactory<CategoryFactory> */
    use HasFactory;

    /**
     * The store the category belongs to.
     *
     * @return BelongsTo<Store, $this>
     */
    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'id_store', 'id_store');
    }

    /**
     * The products in this category.
     *
     * @return HasMany<Product, $this>
     */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class, 'id_cat', 'id_cat');
    }
}

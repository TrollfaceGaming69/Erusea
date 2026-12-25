<?php

namespace App\Models;

use App\Enums\Currency;
use App\Enums\StoreCategory;
use App\Enums\UserStatus;
use Database\Factories\StoreFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

/**
 * A store created by an admin. Employees join it by registering with its
 * store code.
 */
#[Table(key: 'id_store')]
#[Fillable(['id_admin', 'store_name', 'store_code', 'currency', 'store_category'])]
class Store extends Model
{
    /** @use HasFactory<StoreFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'currency' => Currency::class,
            'store_category' => StoreCategory::class,
        ];
    }

    /**
     * The admin who owns the store.
     *
     * @return BelongsTo<Admin, $this>
     */
    public function admin(): BelongsTo
    {
        return $this->belongsTo(Admin::class, 'id_admin', 'id_admin');
    }

    /**
     * Everyone who registered with this store's code, pending or approved.
     *
     * @return HasMany<User, $this>
     */
    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'id_store', 'id_store');
    }

    /**
     * Users still waiting for the admin to accept them.
     *
     * @return HasMany<User, $this>
     */
    public function applicants(): HasMany
    {
        return $this->users()->where('status', UserStatus::Pending);
    }

    /**
     * Employee records of the store's approved users. Each employee's name
     * and email are read from its user.
     *
     * @return HasManyThrough<Employee, User, $this>
     */
    public function employees(): HasManyThrough
    {
        return $this->hasManyThrough(Employee::class, User::class, 'id_store', 'id_user', 'id_store', 'id_user');
    }

    /**
     * The store's product categories.
     *
     * @return HasMany<Category, $this>
     */
    public function categories(): HasMany
    {
        return $this->hasMany(Category::class, 'id_store', 'id_store');
    }

    /**
     * Every product the store sells, in any category.
     *
     * @return HasMany<Product, $this>
     */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class, 'id_store', 'id_store');
    }

    /**
     * Every sale recorded by this store.
     *
     * @return HasMany<Transaction, $this>
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class, 'id_store', 'id_store');
    }
}

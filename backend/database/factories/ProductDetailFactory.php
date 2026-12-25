<?php

namespace Database\Factories;

use App\Models\Product;
use App\Models\ProductDetail;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ProductDetail>
 */
class ProductDetailFactory extends Factory
{
    /**
     * Define the model's default state: a whole-rupiah price and some stock.
     *
     * Without an id_product, it saves a new product with make() and save(),
     * because ProductFactory's create() would already add a detail row.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_product' => function (): int {
                $product = Product::factory()->make();
                $product->save();

                return $product->id_product;
            },
            'price' => fake()->numberBetween(1, 100) * 500,
            'stock' => fake()->numberBetween(0, 50),
            'measurement_unit' => 'piece',
        ];
    }
}

<?php

namespace Database\Factories;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductDetail;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    /**
     * Define the model's default state: a product without an image, in the
     * same store as its category.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_cat' => Category::factory(),
            'id_store' => fn (array $attributes): int => Category::query()->findOrFail($attributes['id_cat'])->id_store,
            'product_name' => ucfirst(fake()->words(3, true)),
            'desc' => fake()->sentence(),
        ];
    }

    /**
     * Give every created product its price, stock and unit, unless
     * withDetail() already created them.
     */
    public function configure(): static
    {
        return $this->afterCreating(function (Product $product): void {
            if ($product->detail()->doesntExist()) {
                ProductDetail::factory()->create(['id_product' => $product->id_product]);
            }
        });
    }

    /**
     * Create the product with the given price, stock or unit.
     *
     * @param  array{price?: int|float|string, stock?: int, measurement_unit?: string}  $attributes
     */
    public function withDetail(array $attributes): static
    {
        return $this->has(ProductDetail::factory()->state($attributes), 'detail');
    }

    /**
     * Indicate that the product has an image stored on ImageKit.
     */
    public function withImage(): static
    {
        return $this->state(fn (array $attributes) => [
            'img_url' => 'https://ik.imagekit.io/erusea-test/Erusea/Products/'.fake()->uuid().'.webp',
            'img_file_id' => fake()->regexify('[a-f0-9]{24}'),
        ]);
    }
}

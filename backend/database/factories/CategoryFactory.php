<?php

namespace Database\Factories;

use App\Models\Category;
use App\Models\Store;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Category>
 */
class CategoryFactory extends Factory
{
    /**
     * Define the model's default state: a category without an image.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_store' => Store::factory(),
            'category_name' => ucfirst(fake()->unique()->words(2, true)),
            'unit' => fake()->randomElement(['piece', 'kg', 'liter', 'pack', 'bottle']),
            'desc' => fake()->sentence(),
        ];
    }

    /**
     * Indicate that the category has an image stored on ImageKit.
     */
    public function withImage(): static
    {
        return $this->state(fn (array $attributes) => [
            'img_url' => 'https://ik.imagekit.io/erusea-test/Erusea/Categories/'.fake()->uuid().'.webp',
            'img_file_id' => fake()->regexify('[a-f0-9]{24}'),
        ]);
    }
}

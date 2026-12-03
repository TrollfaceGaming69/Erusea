<?php

namespace Database\Factories;

use App\Enums\Currency;
use App\Enums\StoreCategory;
use App\Models\Admin;
use App\Models\Store;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Store>
 */
class StoreFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * Store codes look like "abcd-1234": 9 characters with a letter, a number
     * and a special character, so they pass the store code rule.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_admin' => Admin::factory(),
            'store_name' => fake()->company(),
            'store_code' => fake()->unique()->bothify('????-####'),
            'currency' => fake()->randomElement(Currency::cases()),
            'store_category' => fake()->randomElement(StoreCategory::cases()),
        ];
    }
}

<?php

namespace Database\Factories;

use App\Enums\UserStatus;
use App\Models\Store;
use App\Models\User;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    /**
     * Define the model's default state: a pending applicant of a new store.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_store' => Store::factory(),
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'password' => static::$password ??= Hash::make('password'),
            'status' => UserStatus::Pending,
            'last_seen_at' => null,
            'remember_token' => Str::random(10),
        ];
    }

    /**
     * Indicate that the store's admin has accepted the user.
     */
    public function approved(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => UserStatus::Approved,
        ]);
    }

    /**
     * Indicate when the user last made a request.
     */
    public function lastSeen(DateTimeInterface $lastSeenAt): static
    {
        return $this->state(fn (array $attributes) => [
            'last_seen_at' => $lastSeenAt,
        ]);
    }
}

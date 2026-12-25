<?php

namespace Database\Factories;

use App\Models\ProductDetail;
use App\Models\Transaction;
use App\Models\TransactionDetail;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TransactionDetail>
 */
class TransactionDetailFactory extends Factory
{
    /**
     * Define a detail row whose subtotal is its unit price multiplied by its amount.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $amount = fake()->numberBetween(1, 8);
        $unitPrice = fake()->randomElement([2500, 3500, 5000, 10000, 15000, 25000]);

        return [
            'id_transaction' => Transaction::factory(),
            'id_pro_detail' => ProductDetail::factory(),
            'product_name' => ucfirst(fake()->words(2, true)),
            'measurement_unit' => fake()->randomElement(['piece', 'pack', 'bottle', 'kg']),
            'amount' => $amount,
            'unit_price' => number_format($unitPrice, 2, '.', ''),
            'subtotal' => number_format($amount * $unitPrice, 2, '.', ''),
        ];
    }

    /**
     * Keep the linked transaction totals consistent when a detail is created directly.
     */
    public function configure(): static
    {
        return $this->afterCreating(function (TransactionDetail $detail): void {
            $transaction = $detail->transaction;

            if ($transaction === null) {
                return;
            }

            $subtotalCents = (int) round((float) $transaction->details()->sum('subtotal') * 100);
            $taxCents = (int) round($subtotalCents * 11 / 100);

            $transaction->update([
                'subtotal' => number_format($subtotalCents / 100, 2, '.', ''),
                'tax' => number_format($taxCents / 100, 2, '.', ''),
                'total_price' => number_format(($subtotalCents + $taxCents) / 100, 2, '.', ''),
            ]);
        });
    }
}

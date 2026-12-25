<?php

namespace Database\Factories;

use App\Enums\PaymentMethod;
use App\Models\Employee;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\TransactionDetail;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Transaction>
 */
class TransactionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id_store' => Store::factory(),
            'id_employee' => Employee::factory(),
            'transaction_code' => fake()->unique()->regexify('[A-Z]{3}[0-9]{3}'),
            'transaction_date' => fake()->dateTimeBetween('-10 days', 'now'),
            'subtotal' => '0.00',
            'tax' => '0.00',
            'total_price' => '0.00',
            'payment_method' => fake()->randomElement(PaymentMethod::cases()),
            'status' => 'Complete',
            'cashier_name' => fake()->name(),
        ];
    }

    /**
     * Add sample item rows and keep the parent totals consistent with them.
     */
    public function configure(): static
    {
        return $this->afterCreating(function (Transaction $transaction): void {
            if ($transaction->details()->doesntExist()) {
                TransactionDetail::factory()
                    ->count(fake()->numberBetween(1, 3))
                    ->create(['id_transaction' => $transaction->id_transaction]);
            }

            $this->syncTotals($transaction);
        });
    }

    /**
     * Set the payment method for this completed transaction.
     */
    public function paidWith(PaymentMethod $paymentMethod): static
    {
        return $this->state(fn (array $attributes): array => [
            'payment_method' => $paymentMethod,
            'status' => 'Complete',
        ]);
    }

    /**
     * Recalculate the transaction's subtotal, tax and total from its detail rows.
     */
    private function syncTotals(Transaction $transaction): void
    {
        $subtotalCents = (int) round((float) $transaction->details()->sum('subtotal') * 100);
        $taxCents = (int) round($subtotalCents * 11 / 100);

        $transaction->update([
            'subtotal' => number_format($subtotalCents / 100, 2, '.', ''),
            'tax' => number_format($taxCents / 100, 2, '.', ''),
            'total_price' => number_format(($subtotalCents + $taxCents) / 100, 2, '.', ''),
        ]);
    }
}

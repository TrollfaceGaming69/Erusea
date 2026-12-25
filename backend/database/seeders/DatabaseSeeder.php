<?php

namespace Database\Seeders;

use App\Enums\Currency;
use App\Enums\EmployeeRole;
use App\Enums\PaymentMethod;
use App\Enums\Permission;
use App\Enums\StoreCategory;
use App\Enums\Weekday;
use App\Models\Admin;
use App\Models\Attendance;
use App\Models\Category;
use App\Models\Employee;
use App\Models\EmployeePermission;
use App\Models\EmployeeShift;
use App\Models\Product;
use App\Models\Store;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

/**
 * Seed the demo store, its employee and inventory, then a small sales history.
 */
class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed a demo admin with a store, one approved employee and one pending
     * applicant, plus inventory and six completed demo sales.
     */
    public function run(): void
    {
        $admin = Admin::factory()->create([
            'name' => 'Demo Admin',
            'email' => 'demo-admin@erusea.test',
            'password' => 'secret123!',
        ]);

        $store = Store::factory()->create([
            'id_admin' => $admin->id_admin,
            'store_name' => 'Demo Store',
            'store_code' => 'demo-1234',
            'currency' => Currency::Idr,
            'store_category' => StoreCategory::Grocery,
        ]);

        $employeeUser = User::factory()->approved()->create([
            'id_store' => $store->id_store,
            'name' => 'Demo Employee',
            'email' => 'demo-employee@erusea.test',
            'password' => 'secret123!',
        ]);

        $employee = Employee::factory()->withRole(EmployeeRole::Cashier)->create([
            'id_user' => $employeeUser->id_user,
            'phone_num' => '+62 812-0000-0000',
        ]);

        foreach ([Weekday::Monday, Weekday::Tuesday, Weekday::Wednesday, Weekday::Thursday, Weekday::Friday] as $day) {
            EmployeeShift::factory()->create([
                'id_employee' => $employee->id_employee,
                'day' => $day,
                'start_time' => '08:00',
                'end_time' => '16:00',
            ]);
        }

        EmployeePermission::factory()->create([
            'id_employee' => $employee->id_employee,
            'permission' => Permission::ManageTransaction,
        ]);

        $today = Employee::localNow();
        Attendance::factory()->create([
            'id_employee' => $employee->id_employee,
            'date' => $today->subDays(1)->format('Y-m-d'),
            'check_in' => '07:58',
            'check_out' => '16:02',
        ]);
        Attendance::factory()->late('08:20')->create([
            'id_employee' => $employee->id_employee,
            'date' => $today->subDays(2)->format('Y-m-d'),
            'check_out' => '16:00',
        ]);

        User::factory()->create([
            'id_store' => $store->id_store,
            'name' => 'Demo Applicant',
            'email' => 'demo-applicant@erusea.test',
            'password' => 'secret123!',
        ]);

        $this->seedInventory($store);
        $this->seedDemoTransactions($store, $employee);
    }

    /**
     * Add the demo categories and products. Each product is listed as
     * [name, price, stock].
     */
    private function seedInventory(Store $store): void
    {
        $inventory = [
            ['Bakery', 'piece', 'Fresh bread and pastries', [
                ['Croissant butter filling', 45000, 20],
                ['Brown bread 400g', 37800, 15],
                ['Ciabatta 500g', 6500, 3],
            ]],
            ['Beverages', 'bottle', 'Drinks and milk', [
                ['Aqua 600Ml', 5000, 48],
                ['Susu ultra 1L', 27800, 0],
            ]],
            ['Noodles', 'pack', 'Instant noodles', [
                ['Indomie Goreng', 3000, 30],
                ['Mie Sedaap Goreng', 3500, 5],
            ]],
        ];

        foreach ($inventory as [$categoryName, $unit, $description, $products]) {
            $category = Category::factory()->create([
                'id_store' => $store->id_store,
                'category_name' => $categoryName,
                'unit' => $unit,
                'desc' => $description,
            ]);

            foreach ($products as [$productName, $price, $stock]) {
                Product::factory()
                    ->withDetail(['price' => $price, 'stock' => $stock, 'measurement_unit' => $unit])
                    ->create([
                        'id_cat' => $category->id_cat,
                        'product_name' => $productName,
                        'desc' => null,
                    ]);
            }
        }
    }

    /**
     * Add six completed transactions using demo products without decrementing inventory.
     */
    private function seedDemoTransactions(Store $store, Employee $employee): void
    {
        $products = $store->products()
            ->with('detail')
            ->get()
            ->filter(fn (Product $product): bool => $product->detail !== null && $product->detail->stock > 0)
            ->values();
        $productCount = $products->count();

        if ($productCount === 0) {
            return;
        }

        $daysAgo = [9, 7, 6, 4, 2, 0];
        $cashierName = $employee->user->name;

        foreach ($daysAgo as $index => $days) {
            $selectedProducts = collect([
                $products->get($index % $productCount),
                $products->get(($index + 2) % $productCount),
            ])->filter()->unique('id_product')->values();

            $lines = [];
            $subtotalCents = 0;

            foreach ($selectedProducts as $product) {
                $detail = $product->detail;
                $quantity = 1 + ($index % 2);
                $unitPriceCents = (int) round((float) $detail->price * 100);
                $lineSubtotalCents = $unitPriceCents * $quantity;
                $subtotalCents += $lineSubtotalCents;

                $lines[] = [
                    'product' => $product,
                    'detail' => $detail,
                    'quantity' => $quantity,
                    'unit_price_cents' => $unitPriceCents,
                    'subtotal_cents' => $lineSubtotalCents,
                ];
            }

            $taxCents = (int) round($subtotalCents * 11 / 100);
            $totalCents = $subtotalCents + $taxCents;

            $transaction = $store->transactions()->create([
                'id_employee' => $employee->id_employee,
                'transaction_code' => sprintf('DMO%03d', $index + 1),
                'transaction_date' => Employee::localNow()->subDays($days)->setTimezone('UTC'),
                'subtotal' => number_format($subtotalCents / 100, 2, '.', ''),
                'tax' => number_format($taxCents / 100, 2, '.', ''),
                'total_price' => number_format($totalCents / 100, 2, '.', ''),
                'payment_method' => $index % 2 === 0 ? PaymentMethod::Cash : PaymentMethod::Debit,
                'status' => 'Complete',
                'cashier_name' => $cashierName,
            ]);

            foreach ($lines as $line) {
                $transaction->details()->create([
                    'id_pro_detail' => $line['detail']->id_pro_detail,
                    'product_name' => $line['product']->product_name,
                    'measurement_unit' => $line['detail']->measurement_unit,
                    'amount' => $line['quantity'],
                    'unit_price' => number_format($line['unit_price_cents'] / 100, 2, '.', ''),
                    'subtotal' => number_format($line['subtotal_cents'] / 100, 2, '.', ''),
                ]);
            }
        }
    }
}

<?php

namespace Tests\Feature;

use App\Enums\Permission;
use App\Models\Admin;
use App\Models\Category;
use App\Models\Employee;
use App\Models\EmployeePermission;
use App\Models\Product;
use App\Models\ProductDetail;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TransactionTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private Admin $admin;

    private User $employeeUser;

    private Employee $employee;

    private Product $product;

    private ProductDetail $detail;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = Admin::factory()->create();
        $this->store = Store::factory()->create(['id_admin' => $this->admin->id_admin]);
        $this->employeeUser = User::factory()->create([
            'id_store' => $this->store->id_store,
            'name' => 'Supardi',
            'status' => 'approved',
        ]);
        $this->employee = Employee::create([
            'id_user' => $this->employeeUser->id_user,
            'id_store' => $this->store->id_store,
            'role' => 'Cashier',
            'status' => 'Active',
        ]);

        $category = Category::factory()->create(['id_store' => $this->store->id_store]);
        $this->product = Product::factory()->create([
            'id_store' => $this->store->id_store,
            'id_cat' => $category->id_cat,
            'product_name' => 'Croissant',
        ]);
        $this->detail = $this->product->detail;
        $this->detail->update([
            'price' => 45000,
            'stock' => 5,
            'measurement_unit' => 'pcs',
        ]);
    }

    public function test_employee_can_record_a_sale_and_decrement_stock(): void
    {
        // Subtotal: 45,000 * 2 = 90,000; Tax (11%): 9,900; Total: 99,900
        $this->actingAs($this->employeeUser, 'web')
            ->postJson('/api/user/transactions', [
                'transaction_code' => 'JKW001',
                'payment_method' => 'cash',
                'items' => [
                    ['id_product' => $this->product->id_product, 'quantity' => 2],
                ],
                'total' => 99900,
            ])
            ->assertCreated()
            ->assertJsonPath('data.code', 'JKW001')
            ->assertJsonPath('data.payment_method', 'cash')
            ->assertJsonPath('data.cashier_name', 'Supardi')
            ->assertJsonPath('data.subtotal', 90000)
            ->assertJsonPath('data.tax', 9900)
            ->assertJsonPath('data.total', 99900)
            ->assertJsonPath('data.items.0.name', 'Croissant')
            ->assertJsonPath('data.items.0.quantity', 2);

        $this->assertSame(3, $this->detail->fresh()->stock);
    }

    public function test_store_rejects_insufficient_stock_duplicate_code_and_stale_total(): void
    {
        $this->actingAs($this->employeeUser, 'web')
            ->postJson('/api/user/transactions', [
                'transaction_code' => 'JKW002',
                'payment_method' => 'debit',
                'items' => [
                    ['id_product' => $this->product->id_product, 'quantity' => 9],
                ],
                'total' => 449550,
            ])
            ->assertUnprocessable()
            ->assertJsonPath('errors', [
                'items.0.quantity' => ['Only 5 left of Croissant'],
            ]);

        $this->actingAs($this->employeeUser, 'web')
            ->postJson('/api/user/transactions', [
                'transaction_code' => 'JKW002',
                'payment_method' => 'debit',
                'items' => [
                    ['id_product' => $this->product->id_product, 'quantity' => 1],
                ],
                'total' => 1000,
            ])
            ->assertConflict()
            ->assertJsonPath('total', 49950);

        Transaction::create([
            'id_store' => $this->store->id_store,
            'id_employee' => $this->employee->id_employee,
            'transaction_code' => 'JKW002',
            'transaction_date' => now(),
            'subtotal' => 45000,
            'tax' => 4950,
            'total_price' => 49950,
            'payment_method' => 'cash',
            'status' => 'Complete',
            'cashier_name' => 'Supardi',
        ]);

        $this->actingAs($this->employeeUser, 'web')
            ->postJson('/api/user/transactions', [
                'transaction_code' => 'JKW002',
                'payment_method' => 'cash',
                'items' => [
                    ['id_product' => $this->product->id_product, 'quantity' => 1],
                ],
                'total' => 49950,
            ])
            ->assertConflict()
            ->assertJsonPath('code_taken', true);
    }

    public function test_admin_and_employee_can_filter_summarize_show_and_delete_store_transactions(): void
    {
        $tx = Transaction::create([
            'id_store' => $this->store->id_store,
            'id_employee' => $this->employee->id_employee,
            'transaction_code' => 'ABC123',
            'transaction_date' => now(),
            'subtotal' => 45000,
            'tax' => 4950,
            'total_price' => 49950,
            'payment_method' => 'cash',
            'status' => 'Complete',
            'cashier_name' => 'Supardi',
        ]);

        $otherStore = Store::factory()->create();
        Transaction::create([
            'id_store' => $otherStore->id_store,
            'transaction_code' => 'OTH999',
            'transaction_date' => now(),
            'subtotal' => 10000,
            'tax' => 1100,
            'total_price' => 11100,
            'payment_method' => 'debit',
            'status' => 'Complete',
            'cashier_name' => 'Other',
        ]);

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/transactions?search=abc&method=cash&range=day')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.code', 'ABC123')
            ->assertJsonPath('meta.total', 1);

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/transactions/summary')
            ->assertOk()
            ->assertJsonPath('data.today_count', 1)
            ->assertJsonPath('data.today_total', 49950);

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/transactions/OTH999')
            ->assertNotFound();

        $this->actingAs($this->employeeUser, 'web')
            ->deleteJson("/api/user/transactions/{$tx->transaction_code}")
            ->assertForbidden();

        EmployeePermission::create([
            'id_employee' => $this->employee->id_employee,
            'permission' => Permission::ManageTransaction->value,
        ]);

        $this->actingAs($this->employeeUser, 'web')
            ->deleteJson("/api/user/transactions/{$tx->transaction_code}")
            ->assertOk();

        $this->assertDatabaseMissing('transactions', ['id_transaction' => $tx->id_transaction]);
    }
}

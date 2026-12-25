<?php

namespace Tests\Feature;

use App\Enums\Permission;
use App\Models\Admin;
use App\Models\Category;
use App\Models\Employee;
use App\Models\EmployeePermission;
use App\Models\Product;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class InventoryReadTest extends TestCase
{
    use RefreshDatabase;

    /**
     * The store whose inventory these tests read.
     */
    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
    }

    /**
     * Create an approved employee of the test store.
     */
    private function employee(): User
    {
        $user = User::factory()->approved()->create(['id_store' => $this->store->id_store]);
        Employee::factory()->create(['id_user' => $user->id_user]);

        return $user;
    }

    /**
     * Create a category of the test store.
     *
     * @param  array<string, mixed>  $attributes
     */
    private function category(array $attributes = []): Category
    {
        return Category::factory()->create(array_merge(['id_store' => $this->store->id_store], $attributes));
    }

    /**
     * The inventory endpoints, under both prefixes.
     *
     * @return array<string, array{string}>
     */
    public static function inventoryPaths(): array
    {
        return [
            'admin categories' => ['/api/admin/categories'],
            'admin products' => ['/api/admin/products'],
            'employee categories' => ['/api/user/categories'],
            'employee products' => ['/api/user/products'],
        ];
    }

    public function test_an_admin_sees_their_stores_categories_by_name(): void
    {
        $noodles = $this->category(['category_name' => 'Noodles', 'unit' => 'pack', 'desc' => null]);
        $bakery = Category::factory()->withImage()->create([
            'id_store' => $this->store->id_store,
            'category_name' => 'Bakery',
            'unit' => 'piece',
            'desc' => 'Fresh bread',
        ]);
        Category::factory()->create(['category_name' => 'Another store']);

        $this->actingAs($this->store->admin, 'admin')
            ->getJson('/api/admin/categories')
            ->assertOk()
            ->assertExactJson([
                'message' => 'Categories of your store.',
                'data' => [
                    [
                        'id' => $bakery->id_cat,
                        'category_name' => 'Bakery',
                        'unit' => 'piece',
                        'desc' => 'Fresh bread',
                        'img_url' => $bakery->img_url,
                    ],
                    [
                        'id' => $noodles->id_cat,
                        'category_name' => 'Noodles',
                        'unit' => 'pack',
                        'desc' => null,
                        'img_url' => null,
                    ],
                ],
            ]);
    }

    public function test_an_admin_sees_their_stores_products_with_price_stock_and_unit(): void
    {
        $category = $this->category();
        $croissant = Product::factory()
            ->withImage()
            ->withDetail(['price' => 45000, 'stock' => 20, 'measurement_unit' => 'piece'])
            ->create(['id_cat' => $category->id_cat, 'product_name' => 'Croissant', 'desc' => 'Butter filling']);
        $baguette = Product::factory()
            ->withDetail(['price' => '12500.50', 'stock' => 0, 'measurement_unit' => 'piece'])
            ->create(['id_cat' => $category->id_cat, 'product_name' => 'Baguette', 'desc' => null]);
        Product::factory()->create(['product_name' => 'Another store']);

        $this->actingAs($this->store->admin, 'admin')
            ->getJson('/api/admin/products')
            ->assertOk()
            ->assertExactJson([
                'message' => 'Products of your store.',
                'data' => [
                    [
                        'id' => $baguette->id_product,
                        'id_cat' => $category->id_cat,
                        'product_name' => 'Baguette',
                        'desc' => null,
                        'img_url' => null,
                        'price' => 12500.5,
                        'stock' => 0,
                        'measurement_unit' => 'piece',
                    ],
                    [
                        'id' => $croissant->id_product,
                        'id_cat' => $category->id_cat,
                        'product_name' => 'Croissant',
                        'desc' => 'Butter filling',
                        'img_url' => $croissant->img_url,
                        'price' => 45000.0,
                        'stock' => 20,
                        'measurement_unit' => 'piece',
                    ],
                ],
            ]);
    }

    public function test_the_imagekit_file_ids_are_never_returned(): void
    {
        $category = Category::factory()->withImage()->create(['id_store' => $this->store->id_store]);
        Product::factory()->withImage()->create(['id_cat' => $category->id_cat]);
        $admin = $this->store->admin;

        $this->actingAs($admin, 'admin')->getJson('/api/admin/categories')->assertJsonMissingPath('data.0.img_file_id');
        $this->actingAs($admin, 'admin')->getJson('/api/admin/products')->assertJsonMissingPath('data.0.img_file_id');
    }

    public function test_an_employee_without_permissions_sees_the_same_inventory_as_the_admin(): void
    {
        $category = $this->category();
        Product::factory()->count(2)->create(['id_cat' => $category->id_cat]);
        Product::factory()->create();
        $admin = $this->store->admin;
        $employee = $this->employee();

        $adminCategories = $this->actingAs($admin, 'admin')->getJson('/api/admin/categories')->assertOk()->json('data');
        $adminProducts = $this->actingAs($admin, 'admin')->getJson('/api/admin/products')->assertOk()->json('data');

        $this->actingAs($employee, 'web')
            ->getJson('/api/user/categories')
            ->assertOk()
            ->assertJsonPath('data', $adminCategories);
        $this->actingAs($employee, 'web')
            ->getJson('/api/user/products')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data', $adminProducts);
    }

    public function test_a_store_without_inventory_gets_empty_lists(): void
    {
        $this->actingAs($this->employee(), 'web')->getJson('/api/user/categories')->assertOk()->assertExactJson([
            'message' => 'Categories of your store.',
            'data' => [],
        ]);
        $this->actingAs($this->employee(), 'web')->getJson('/api/user/products')->assertOk()->assertJsonPath('data', []);
    }

    #[DataProvider('inventoryPaths')]
    public function test_a_guest_cannot_read_the_inventory(string $path): void
    {
        $this->getJson($path)->assertUnauthorized();
    }

    #[DataProvider('inventoryPaths')]
    public function test_the_inventory_needs_a_request_from_the_frontend(string $path): void
    {
        $this->actingAs($this->store->admin, 'admin')
            ->actingAs($this->employee(), 'web')
            ->withoutHeader('Referer')
            ->getJson($path)
            ->assertBadRequest();
    }

    public function test_an_admin_cannot_read_the_employee_inventory_routes(): void
    {
        $this->actingAs($this->store->admin, 'admin')->getJson('/api/user/products')->assertUnauthorized();
    }

    public function test_an_employee_cannot_read_the_admin_inventory_routes(): void
    {
        $this->actingAs($this->employee(), 'web')->getJson('/api/admin/products')->assertUnauthorized();
    }

    public function test_a_pending_employee_cannot_read_the_inventory(): void
    {
        $applicant = User::factory()->create(['id_store' => $this->store->id_store]);

        $this->actingAs($applicant, 'web')->getJson('/api/user/categories')->assertForbidden();
        $this->actingAs($applicant, 'web')->getJson('/api/user/products')->assertForbidden();
    }

    public function test_an_admin_without_a_store_is_asked_to_create_it_first(): void
    {
        $admin = Admin::factory()->create();

        $this->actingAs($admin, 'admin')
            ->getJson('/api/admin/categories')
            ->assertConflict()
            ->assertExactJson(['message' => 'You need to create your store first.']);
        $this->actingAs($admin, 'admin')->getJson('/api/admin/products')->assertConflict();
    }

    public function test_an_employees_own_account_lists_their_permissions_in_the_overlays_order(): void
    {
        $user = $this->employee();
        foreach ([Permission::ManageInventory, Permission::ManageTransaction] as $permission) {
            EmployeePermission::factory()->create([
                'id_employee' => $user->employee->id_employee,
                'permission' => $permission,
            ]);
        }

        $this->actingAs($user, 'web')
            ->getJson('/api/user/me')
            ->assertOk()
            ->assertJsonPath('data.permissions', ['Manage Transaction', 'Manage Inventory']);
    }

    public function test_an_employee_without_permissions_gets_an_empty_list(): void
    {
        $this->actingAs($this->employee(), 'web')
            ->getJson('/api/user/me')
            ->assertOk()
            ->assertJsonPath('data.permissions', []);
    }
}

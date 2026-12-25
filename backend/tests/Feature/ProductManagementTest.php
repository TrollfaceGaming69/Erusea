<?php

namespace Tests\Feature;

use App\Enums\Permission;
use App\Exceptions\ImageUploadFailed;
use App\Models\Category;
use App\Models\Employee;
use App\Models\EmployeePermission;
use App\Models\Product;
use App\Models\ProductDetail;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class ProductManagementTest extends TestCase
{
    use RefreshDatabase;

    private const UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

    private const FILES_URL = 'https://api.imagekit.io/v1/files';

    private const NEW_URL = 'https://ik.imagekit.io/erusea/Erusea/Products/store-1-croissant_abc.jpg';

    private const NEW_FILE_ID = 'new-file-id';

    /**
     * The store whose products these tests change.
     */
    private Store $store;

    /**
     * A category of the store.
     */
    private Category $category;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.imagekit.private_key' => 'private_test_key']);
        $this->store = Store::factory()->create();
        $this->category = Category::factory()->create(['id_store' => $this->store->id_store]);
    }

    /**
     * Answer ImageKit uploads with a new file, and deletes with success.
     */
    private function fakeImageKit(): void
    {
        Http::fake([
            self::UPLOAD_URL => Http::response(['fileId' => self::NEW_FILE_ID, 'url' => self::NEW_URL]),
            self::FILES_URL.'/*' => Http::response(null, 204),
        ]);
    }

    /**
     * Log in as the store's admin.
     */
    private function asAdmin(): static
    {
        return $this->actingAs($this->store->admin, 'admin');
    }

    /**
     * Log in as an approved employee of the store with the given permissions.
     *
     * @param  list<Permission>  $permissions
     */
    private function asEmployee(array $permissions = []): static
    {
        $user = User::factory()->approved()->create(['id_store' => $this->store->id_store]);
        $employee = Employee::factory()->create(['id_user' => $user->id_user]);

        foreach ($permissions as $permission) {
            EmployeePermission::factory()->create(['id_employee' => $employee->id_employee, 'permission' => $permission]);
        }

        return $this->actingAs($user, 'web');
    }

    /**
     * A valid new product in the test store's category.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function newProduct(array $overrides = []): array
    {
        return array_merge([
            'id_cat' => $this->category->id_cat,
            'product_name' => 'Croissant',
            'price' => 45000,
            'stock' => 20,
            'measurement_unit' => 'piece',
            'desc' => 'Butter filling',
        ], $overrides);
    }

    /**
     * Create a product of the test store's category.
     *
     * @param  array{price?: int|float|string, stock?: int, measurement_unit?: string}  $detail
     * @param  array<string, mixed>  $attributes
     */
    private function product(array $detail = [], array $attributes = []): Product
    {
        return Product::factory()
            ->withDetail(array_merge(['price' => 45000, 'stock' => 20, 'measurement_unit' => 'piece'], $detail))
            ->create(array_merge(['id_cat' => $this->category->id_cat], $attributes));
    }

    /**
     * Send a multipart request the way the frontend does, with "_method"
     * set when editing.
     *
     * @param  array<string, mixed>  $data
     */
    private function multipart(string $path, array $data): TestResponse
    {
        return $this->post($path, $data, ['Accept' => 'application/json']);
    }

    public function test_an_admin_can_add_a_product_with_its_price_stock_and_unit(): void
    {
        Http::fake();

        $response = $this->asAdmin()->postJson('/api/admin/products', $this->newProduct(['product_name' => '  Croissant  ']));

        $product = Product::sole();
        $response->assertCreated()->assertExactJson([
            'message' => 'Product created.',
            'data' => [
                'id' => $product->id_product,
                'id_cat' => $this->category->id_cat,
                'product_name' => 'Croissant',
                'desc' => 'Butter filling',
                'img_url' => null,
                'price' => 45000,
                'stock' => 20,
                'measurement_unit' => 'piece',
            ],
        ]);
        $this->assertSame($this->store->id_store, $product->id_store);
        $this->assertSame('45000.00', $product->detail->price);
        $this->assertSame(1, ProductDetail::count());
        Http::assertNothingSent();
    }

    public function test_stock_starts_at_zero_when_it_is_not_sent(): void
    {
        $product = $this->newProduct();
        unset($product['stock']);

        $this->asAdmin()->postJson('/api/admin/products', $product)
            ->assertCreated()
            ->assertJsonPath('data.stock', 0);
    }

    public function test_a_price_with_two_decimals_is_kept_exactly(): void
    {
        $this->asAdmin()->postJson('/api/admin/products', $this->newProduct(['price' => '12500.55']))
            ->assertCreated()
            ->assertJsonPath('data.price', 12500.55);

        $this->assertSame('12500.55', ProductDetail::sole()->price);
    }

    public function test_an_admin_can_add_a_product_with_an_image_uploaded_to_imagekit(): void
    {
        $this->fakeImageKit();

        $this->asAdmin()->multipart('/api/admin/products', $this->newProduct([
            'image' => UploadedFile::fake()->image('croissant.webp', 300, 200),
        ]))
            ->assertCreated()
            ->assertJsonPath('data.img_url', self::NEW_URL)
            ->assertJsonMissingPath('data.img_file_id');

        $this->assertSame(self::NEW_FILE_ID, Product::sole()->img_file_id);
        Http::assertSent(fn (Request $request): bool => $request->url() === self::UPLOAD_URL
            && $request->hasFile('file', null, "store-{$this->store->id_store}-croissant.webp")
            && collect($request->data())->firstWhere('name', 'folder')['contents'] === '/Erusea/Products');
    }

    /**
     * @return array<string, array{array<string, mixed>, array<string, string>}>
     */
    public static function invalidProducts(): array
    {
        $priceMessage = 'Please enter a valid price';
        $stockMessage = 'Stock must be a whole number of 0 or more';

        return [
            'nothing' => [
                ['id_cat' => null, 'product_name' => null, 'price' => null, 'stock' => null, 'measurement_unit' => null, 'desc' => null],
                [
                    'id_cat' => 'Please select a category',
                    'product_name' => 'Product name is required',
                    'price' => $priceMessage,
                    'stock' => $stockMessage,
                    'measurement_unit' => 'Unit is required',
                ],
            ],
            'a name of only spaces' => [['product_name' => '   '], ['product_name' => 'Product name is required']],
            'an unknown category' => [['id_cat' => 999999], ['id_cat' => 'Please select a category']],
            'a category that is not a number' => [['id_cat' => 'bakery'], ['id_cat' => 'Please select a category']],
            'a zero price' => [['price' => 0], ['price' => $priceMessage]],
            'a negative price' => [['price' => -500], ['price' => $priceMessage]],
            'a price with three decimals' => [['price' => '10.505'], ['price' => $priceMessage]],
            'a price with letters' => [['price' => 'Rp 5000'], ['price' => $priceMessage]],
            'a price too large for the column' => [['price' => '10000000000000'], ['price' => $priceMessage]],
            'a negative stock' => [['stock' => -1], ['stock' => $stockMessage]],
            'a stock with decimals' => [['stock' => 1.5], ['stock' => $stockMessage]],
            'a stock too large for the column' => [['stock' => 2147483648], ['stock' => $stockMessage]],
            'a unit that is too long' => [['measurement_unit' => str_repeat('a', 51)], ['measurement_unit' => 'Unit must not be longer than 50 characters']],
            'a description that is too long' => [['desc' => str_repeat('a', 1001)], ['desc' => 'Description must not be longer than 1000 characters']],
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @param  array<string, string>  $errors
     */
    #[DataProvider('invalidProducts')]
    public function test_an_invalid_product_gets_the_overlays_messages(array $overrides, array $errors): void
    {
        $this->asAdmin()->postJson('/api/admin/products', $this->newProduct($overrides))
            ->assertUnprocessable()
            ->assertJsonPath('errors', array_map(fn (string $message): array => [$message], $errors));

        $this->assertSame(0, Product::count());
    }

    /**
     * Only validation is checked at the column limit: SQLite stores decimals
     * as floating point and rounds a 15-digit price, while MySQL's
     * DECIMAL(15, 2) keeps it exactly.
     */
    public function test_the_largest_price_and_stock_the_columns_hold_are_accepted(): void
    {
        $this->asAdmin()->postJson('/api/admin/products', $this->newProduct(['price' => '9999999999999.99', 'stock' => 2147483647]))
            ->assertCreated()
            ->assertJsonPath('data.stock', 2147483647);
    }

    public function test_a_large_price_is_stored_exactly(): void
    {
        $this->asAdmin()->postJson('/api/admin/products', $this->newProduct(['price' => '123456789.99']))
            ->assertCreated()
            ->assertJsonPath('data.price', 123456789.99);

        $this->assertSame('123456789.99', ProductDetail::sole()->price);
    }

    public function test_another_stores_category_cannot_be_used(): void
    {
        $otherCategory = Category::factory()->create();

        $this->asAdmin()->postJson('/api/admin/products', $this->newProduct(['id_cat' => $otherCategory->id_cat]))
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['id_cat' => ['Please select a category']]);
    }

    public function test_an_invalid_image_is_rejected_before_anything_is_uploaded(): void
    {
        Http::fake();

        $this->asAdmin()->multipart('/api/admin/products', $this->newProduct([
            'image' => UploadedFile::fake()->image('big.jpg')->size(2049),
        ]))
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['image' => ['Image must be 2 MB or smaller']]);

        Http::assertNothingSent();
    }

    public function test_an_image_upload_without_a_private_key_answers_503_and_saves_nothing(): void
    {
        config(['services.imagekit.private_key' => null]);
        Http::fake();

        $this->asAdmin()->multipart('/api/admin/products', $this->newProduct(['image' => UploadedFile::fake()->image('a.jpg')]))
            ->assertServiceUnavailable()
            ->assertExactJson(['message' => ImageUploadFailed::NOT_CONFIGURED_MESSAGE]);

        $this->assertSame(0, Product::count());
        Http::assertNothingSent();
    }

    public function test_a_failed_imagekit_upload_answers_502_and_saves_nothing(): void
    {
        Http::fake([self::UPLOAD_URL => Http::failedConnection()]);

        $this->asAdmin()->multipart('/api/admin/products', $this->newProduct(['image' => UploadedFile::fake()->image('a.jpg')]))
            ->assertStatus(502);

        $this->assertSame(0, Product::count());
    }

    public function test_a_product_whose_detail_row_fails_to_save_is_not_kept_and_its_image_is_deleted(): void
    {
        $this->fakeImageKit();
        ProductDetail::creating(function (): never {
            throw new RuntimeException('The database went away.');
        });

        $this->withoutExceptionHandling();

        try {
            $this->asAdmin()->multipart('/api/admin/products', $this->newProduct(['image' => UploadedFile::fake()->image('a.jpg')]));
            $this->fail('The request should have failed.');
        } catch (RuntimeException $exception) {
            $this->assertSame('The database went away.', $exception->getMessage());
        }

        $this->assertSame(0, Product::count());
        Http::assertSent(fn (Request $request): bool => $request->method() === 'DELETE'
            && $request->url() === self::FILES_URL.'/'.self::NEW_FILE_ID);
    }

    public function test_an_admin_can_change_the_price_and_stock_and_the_rest_stay(): void
    {
        Http::fake();
        $product = $this->product(['price' => 45000, 'stock' => 20], ['product_name' => 'Croissant', 'desc' => 'Butter filling']);

        $this->asAdmin()->patchJson("/api/admin/products/{$product->id_product}", ['price' => '47500.50', 'stock' => 0])
            ->assertOk()
            ->assertExactJson([
                'message' => 'Product updated.',
                'data' => [
                    'id' => $product->id_product,
                    'id_cat' => $this->category->id_cat,
                    'product_name' => 'Croissant',
                    'desc' => 'Butter filling',
                    'img_url' => null,
                    'price' => 47500.5,
                    'stock' => 0,
                    'measurement_unit' => 'piece',
                ],
            ]);

        $this->assertSame(1, ProductDetail::count());
        Http::assertNothingSent();
    }

    public function test_an_admin_can_rename_a_product_and_move_it_to_another_category(): void
    {
        $product = $this->product();
        $drinks = Category::factory()->create(['id_store' => $this->store->id_store]);

        $this->asAdmin()->patchJson("/api/admin/products/{$product->id_product}", [
            'id_cat' => $drinks->id_cat,
            'product_name' => 'Iced tea',
            'measurement_unit' => 'bottle',
            'desc' => '',
        ])
            ->assertOk()
            ->assertJsonPath('data.id_cat', $drinks->id_cat)
            ->assertJsonPath('data.product_name', 'Iced tea')
            ->assertJsonPath('data.measurement_unit', 'bottle')
            ->assertJsonPath('data.desc', null)
            ->assertJsonPath('data.price', 45000);
    }

    public function test_a_product_cannot_move_to_another_stores_category_or_clear_a_required_field(): void
    {
        $product = $this->product();
        $otherCategory = Category::factory()->create();

        $this->asAdmin()->patchJson("/api/admin/products/{$product->id_product}", [
            'id_cat' => $otherCategory->id_cat,
            'product_name' => '',
            'price' => null,
            'stock' => null,
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors', [
                'id_cat' => ['Please select a category'],
                'product_name' => ['Product name is required'],
                'price' => ['Please enter a valid price'],
                'stock' => ['Stock must be a whole number of 0 or more'],
            ]);

        $this->assertSame($this->category->id_cat, $product->fresh()->id_cat);
    }

    public function test_a_new_image_replaces_the_old_one_which_is_deleted_from_imagekit(): void
    {
        $this->fakeImageKit();
        $product = Product::factory()->withImage()->create(['id_cat' => $this->category->id_cat]);
        $oldFileId = $product->img_file_id;

        $this->asAdmin()->multipart("/api/admin/products/{$product->id_product}", [
            '_method' => 'PATCH',
            'stock' => '7',
            'image' => UploadedFile::fake()->image('new.png'),
        ])
            ->assertOk()
            ->assertJsonPath('data.img_url', self::NEW_URL)
            ->assertJsonPath('data.stock', 7);

        $this->assertSame(self::NEW_FILE_ID, $product->fresh()->img_file_id);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'DELETE'
            && $request->url() === self::FILES_URL.'/'.$oldFileId);
    }

    public function test_remove_image_clears_the_image_and_deletes_it_from_imagekit(): void
    {
        $this->fakeImageKit();
        $product = Product::factory()->withImage()->create(['id_cat' => $this->category->id_cat]);
        $oldFileId = $product->img_file_id;

        $this->asAdmin()->multipart("/api/admin/products/{$product->id_product}", ['_method' => 'PATCH', 'remove_image' => '1'])
            ->assertOk()
            ->assertJsonPath('data.img_url', null);

        $this->assertNull($product->fresh()->img_file_id);
        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request): bool => $request->url() === self::FILES_URL.'/'.$oldFileId);
    }

    public function test_an_edit_that_fails_after_the_upload_deletes_the_new_image_and_keeps_the_old_one(): void
    {
        $this->fakeImageKit();
        $product = Product::factory()->withImage()->withDetail(['stock' => 20])->create(['id_cat' => $this->category->id_cat]);
        $oldFileId = $product->img_file_id;
        ProductDetail::updating(function (): never {
            throw new RuntimeException('The database went away.');
        });

        $this->withoutExceptionHandling();

        try {
            $this->asAdmin()->multipart("/api/admin/products/{$product->id_product}", [
                '_method' => 'PATCH',
                'product_name' => 'Renamed',
                'stock' => '3',
                'image' => UploadedFile::fake()->image('new.png'),
            ]);
            $this->fail('The request should have failed.');
        } catch (RuntimeException) {
            // Expected
        }

        $product->refresh();
        $this->assertSame($oldFileId, $product->img_file_id);
        $this->assertNotSame('Renamed', $product->product_name);
        $this->assertSame(20, $product->detail->stock);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'DELETE'
            && $request->url() === self::FILES_URL.'/'.self::NEW_FILE_ID);
        Http::assertNotSent(fn (Request $request): bool => $request->url() === self::FILES_URL.'/'.$oldFileId);
    }

    public function test_deleting_a_product_removes_its_detail_row_and_its_image(): void
    {
        $this->fakeImageKit();
        $product = Product::factory()->withImage()->create(['id_cat' => $this->category->id_cat]);
        $detail = $product->detail;
        $otherProduct = $this->product();

        $this->asAdmin()->deleteJson("/api/admin/products/{$product->id_product}")
            ->assertOk()
            ->assertExactJson(['message' => 'Product deleted.', 'data' => null]);

        $this->assertModelMissing($product);
        $this->assertModelMissing($detail);
        $this->assertModelExists($otherProduct);
        $this->assertModelExists($this->category);
        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'DELETE'
            && $request->url() === self::FILES_URL.'/'.$product->img_file_id);
    }

    public function test_deleting_a_product_without_an_image_sends_nothing_to_imagekit(): void
    {
        Http::fake();

        $this->asAdmin()->deleteJson("/api/admin/products/{$this->product()->id_product}")->assertOk();

        Http::assertNothingSent();
    }

    public function test_another_stores_product_answers_404(): void
    {
        $other = Product::factory()->create(['product_name' => 'Theirs']);
        $message = ['message' => 'No product with this ID in your store.'];

        $this->asAdmin()->patchJson("/api/admin/products/{$other->id_product}", ['price' => 'oops'])
            ->assertNotFound()
            ->assertExactJson($message);
        $this->asAdmin()->deleteJson("/api/admin/products/{$other->id_product}")
            ->assertNotFound()
            ->assertExactJson($message);
        $this->asAdmin()->patchJson('/api/admin/products/999999', ['stock' => 1])->assertNotFound();

        $this->assertModelExists($other);
        $this->assertSame('Theirs', $other->fresh()->product_name);
    }

    public function test_an_employee_without_manage_inventory_cannot_change_products(): void
    {
        $product = $this->product();
        $this->asEmployee([Permission::ManageTransaction]);
        $message = ['message' => "You don't have permission to manage inventory."];

        $this->postJson('/api/user/products', $this->newProduct())->assertForbidden()->assertExactJson($message);
        $this->patchJson("/api/user/products/{$product->id_product}", ['stock' => 0])->assertForbidden()->assertExactJson($message);
        $this->deleteJson("/api/user/products/{$product->id_product}")->assertForbidden()->assertExactJson($message);
        $this->getJson('/api/user/products')->assertOk();

        $this->assertSame(20, $product->detail->fresh()->stock);
        $this->assertSame(1, Product::count());
    }

    public function test_an_employee_with_manage_inventory_can_add_edit_and_delete_products(): void
    {
        Http::fake();
        $this->asEmployee([Permission::ManageInventory]);

        $id = $this->postJson('/api/user/products', $this->newProduct())->assertCreated()->json('data.id');
        $this->patchJson("/api/user/products/{$id}", ['stock' => 3])->assertOk()->assertJsonPath('data.stock', 3);
        $this->deleteJson("/api/user/products/{$id}")->assertOk();

        $this->assertSame(0, Product::count());
        $this->assertSame(0, ProductDetail::count());
    }

    /**
     * @return array<string, array{string, string}>
     */
    public static function changeRoutes(): array
    {
        return [
            'admin add' => ['post', '/api/admin/products'],
            'admin edit' => ['patch', '/api/admin/products/1'],
            'admin delete' => ['delete', '/api/admin/products/1'],
            'employee add' => ['post', '/api/user/products'],
            'employee edit' => ['patch', '/api/user/products/1'],
            'employee delete' => ['delete', '/api/user/products/1'],
        ];
    }

    #[DataProvider('changeRoutes')]
    public function test_a_guest_cannot_change_products(string $method, string $path): void
    {
        $this->json($method, $path, $this->newProduct())->assertUnauthorized();

        $this->assertSame(0, Product::count());
    }
}

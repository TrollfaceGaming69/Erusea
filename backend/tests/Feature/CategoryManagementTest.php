<?php

namespace Tests\Feature;

use App\Enums\Permission;
use App\Exceptions\ImageUploadFailed;
use App\Models\Category;
use App\Models\Employee;
use App\Models\EmployeePermission;
use App\Models\Product;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CategoryManagementTest extends TestCase
{
    use RefreshDatabase;

    private const UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

    private const FILES_URL = 'https://api.imagekit.io/v1/files';

    private const NEW_URL = 'https://ik.imagekit.io/erusea/Erusea/Categories/store-1-bakery_abc.jpg';

    private const NEW_FILE_ID = 'new-file-id';

    /**
     * The store whose categories these tests change.
     */
    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.imagekit.private_key' => 'private_test_key']);
        $this->store = Store::factory()->create();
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
     * Create a category of the test store.
     *
     * @param  array<string, mixed>  $attributes
     */
    private function category(array $attributes = []): Category
    {
        return Category::factory()->create(array_merge(['id_store' => $this->store->id_store], $attributes));
    }

    /**
     * Send an edit with an image the way the frontend does: multipart POST
     * with "_method=PATCH".
     *
     * @param  array<string, mixed>  $data
     */
    private function updateWithFile(int $id, array $data): TestResponse
    {
        return $this->post("/api/admin/categories/{$id}", ['_method' => 'PATCH', ...$data], ['Accept' => 'application/json']);
    }

    public function test_an_admin_can_add_a_category_without_an_image(): void
    {
        Http::fake();

        $response = $this->asAdmin()->postJson('/api/admin/categories', [
            'category_name' => '  Bakery  ',
            'unit' => 'piece',
            'desc' => 'Fresh bread',
        ]);

        $category = Category::sole();
        $response->assertCreated()->assertExactJson([
            'message' => 'Category created.',
            'data' => [
                'id' => $category->id_cat,
                'category_name' => 'Bakery',
                'unit' => 'piece',
                'desc' => 'Fresh bread',
                'img_url' => null,
            ],
        ]);
        $this->assertSame($this->store->id_store, $category->id_store);
        $this->assertNull($category->img_file_id);
        Http::assertNothingSent();
    }

    public function test_an_admin_can_add_a_category_with_an_image_uploaded_to_imagekit(): void
    {
        $this->fakeImageKit();

        $this->asAdmin()->post('/api/admin/categories', [
            'category_name' => 'Bakery',
            'unit' => 'piece',
            'image' => UploadedFile::fake()->image('bread.jpg', 200, 200),
        ], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.img_url', self::NEW_URL)
            ->assertJsonMissingPath('data.img_file_id');

        $category = Category::sole();
        $this->assertSame(self::NEW_URL, $category->img_url);
        $this->assertSame(self::NEW_FILE_ID, $category->img_file_id);
        Http::assertSent(fn (Request $request): bool => $request->url() === self::UPLOAD_URL
            && $request->hasFile('file', null, "store-{$this->store->id_store}-bakery.jpg"));
    }

    /**
     * @return array<string, array{array<string, mixed>, array<string, string>}>
     */
    public static function invalidCategories(): array
    {
        return [
            'nothing' => [[], ['category_name' => 'Category name is required', 'unit' => 'Unit is required']],
            'only spaces' => [
                ['category_name' => '   ', 'unit' => '   '],
                ['category_name' => 'Category name is required', 'unit' => 'Unit is required'],
            ],
            'a unit that is too long' => [
                ['category_name' => 'Bakery', 'unit' => str_repeat('a', 51)],
                ['unit' => 'Unit must not be longer than 50 characters'],
            ],
            'a name that is too long' => [
                ['category_name' => str_repeat('a', 256), 'unit' => 'piece'],
                ['category_name' => 'Category name must not be longer than 255 characters'],
            ],
            'a description that is too long' => [
                ['category_name' => 'Bakery', 'unit' => 'piece', 'desc' => str_repeat('a', 1001)],
                ['desc' => 'Description must not be longer than 1000 characters'],
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  array<string, string>  $errors
     */
    #[DataProvider('invalidCategories')]
    public function test_an_invalid_category_gets_the_overlays_messages(array $data, array $errors): void
    {
        $this->asAdmin()->postJson('/api/admin/categories', $data)
            ->assertUnprocessable()
            ->assertJsonPath('errors', array_map(fn (string $message): array => [$message], $errors));

        $this->assertSame(0, Category::count());
    }

    public function test_a_name_the_store_already_uses_is_rejected_in_any_letter_case(): void
    {
        $this->category(['category_name' => 'Bakery']);

        $this->asAdmin()->postJson('/api/admin/categories', ['category_name' => 'BAKERY', 'unit' => 'piece'])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['category_name' => ['Category already exists']]);
    }

    public function test_another_stores_category_name_can_be_used(): void
    {
        Category::factory()->create(['category_name' => 'Bakery']);

        $this->asAdmin()->postJson('/api/admin/categories', ['category_name' => 'Bakery', 'unit' => 'piece'])->assertCreated();
    }

    /**
     * A double-clicked button can send two creations that both pass
     * validation. The listener saves the first one at the last moment, so
     * this request's insert hits the unique index after its image was
     * uploaded.
     */
    public function test_a_double_submitted_category_is_reported_as_taken_and_its_new_image_deleted(): void
    {
        $this->fakeImageKit();
        Category::creating(function (): void {
            DB::table('categories')->insert(['id_store' => $this->store->id_store, 'category_name' => 'Bakery', 'unit' => 'piece']);
        });

        $this->asAdmin()->post('/api/admin/categories', [
            'category_name' => 'Bakery',
            'unit' => 'piece',
            'image' => UploadedFile::fake()->image('bread.jpg'),
        ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['category_name' => ['Category already exists']]);

        $this->assertSame(1, Category::count());
        Http::assertSent(fn (Request $request): bool => $request->method() === 'DELETE'
            && $request->url() === self::FILES_URL.'/'.self::NEW_FILE_ID);
    }

    /**
     * @return array<string, array{\Closure(): UploadedFile, string}>
     */
    public static function invalidImages(): array
    {
        return [
            'a file over 2 MB' => [fn (): UploadedFile => UploadedFile::fake()->image('big.jpg')->size(2049), 'Image must be 2 MB or smaller'],
            'a PDF' => [fn (): UploadedFile => UploadedFile::fake()->create('menu.pdf', 10, 'application/pdf'), 'Image must be a JPG, PNG or WebP file'],
            'a GIF' => [fn (): UploadedFile => UploadedFile::fake()->image('anim.gif'), 'Image must be a JPG, PNG or WebP file'],
            'an image wider than 4000 pixels' => [fn (): UploadedFile => UploadedFile::fake()->image('wide.png', 4001, 10), 'Image must be at most 4000 × 4000 pixels'],
        ];
    }

    /**
     * @param  \Closure(): UploadedFile  $makeFile
     */
    #[DataProvider('invalidImages')]
    public function test_an_invalid_image_is_rejected_before_anything_is_uploaded(\Closure $makeFile, string $message): void
    {
        Http::fake();

        $this->asAdmin()->post('/api/admin/categories', [
            'category_name' => 'Bakery',
            'unit' => 'piece',
            'image' => $makeFile(),
        ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['image' => [$message]]);

        Http::assertNothingSent();
        $this->assertSame(0, Category::count());
    }

    public function test_an_image_upload_without_a_private_key_answers_503_and_saves_nothing(): void
    {
        config(['services.imagekit.private_key' => null]);
        Http::fake();

        $this->asAdmin()->post('/api/admin/categories', [
            'category_name' => 'Bakery',
            'unit' => 'piece',
            'image' => UploadedFile::fake()->image('bread.jpg'),
        ], ['Accept' => 'application/json'])
            ->assertServiceUnavailable()
            ->assertExactJson(['message' => ImageUploadFailed::NOT_CONFIGURED_MESSAGE]);

        $this->assertSame(0, Category::count());
        Http::assertNothingSent();
    }

    public function test_a_failed_imagekit_upload_answers_502_and_saves_nothing(): void
    {
        Http::fake([self::UPLOAD_URL => Http::response(['message' => 'Server error'], 500)]);

        $this->asAdmin()->post('/api/admin/categories', [
            'category_name' => 'Bakery',
            'unit' => 'piece',
            'image' => UploadedFile::fake()->image('bread.jpg'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(502)
            ->assertExactJson(['message' => "Couldn't upload the image. Please try again."]);

        $this->assertSame(0, Category::count());
    }

    public function test_an_admin_can_change_a_categorys_fields_and_the_rest_stay(): void
    {
        Http::fake();
        $category = Category::factory()->withImage()->create([
            'id_store' => $this->store->id_store,
            'category_name' => 'Bakery',
            'unit' => 'piece',
            'desc' => 'Fresh bread',
        ]);

        $this->asAdmin()->patchJson("/api/admin/categories/{$category->id_cat}", ['unit' => 'loaf'])
            ->assertOk()
            ->assertExactJson([
                'message' => 'Category updated.',
                'data' => [
                    'id' => $category->id_cat,
                    'category_name' => 'Bakery',
                    'unit' => 'loaf',
                    'desc' => 'Fresh bread',
                    'img_url' => $category->img_url,
                ],
            ]);

        $this->asAdmin()->patchJson("/api/admin/categories/{$category->id_cat}", ['desc' => ''])
            ->assertOk()
            ->assertJsonPath('data.desc', null);

        Http::assertNothingSent();
    }

    public function test_a_category_can_keep_its_own_name_in_a_different_letter_case(): void
    {
        $category = $this->category(['category_name' => 'Bakery']);

        $this->asAdmin()->patchJson("/api/admin/categories/{$category->id_cat}", ['category_name' => 'BAKERY'])
            ->assertOk()
            ->assertJsonPath('data.category_name', 'BAKERY');
    }

    public function test_a_category_cannot_take_another_categorys_name(): void
    {
        $this->category(['category_name' => 'Bakery']);
        $noodles = $this->category(['category_name' => 'Noodles']);

        $this->asAdmin()->patchJson("/api/admin/categories/{$noodles->id_cat}", ['category_name' => 'bakery'])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['category_name' => ['Category already exists']]);
    }

    public function test_a_sent_name_or_unit_cannot_be_cleared(): void
    {
        $category = $this->category();

        $this->asAdmin()->patchJson("/api/admin/categories/{$category->id_cat}", ['category_name' => '', 'unit' => null])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['category_name' => ['Category name is required'], 'unit' => ['Unit is required']]);
    }

    public function test_a_new_image_replaces_the_old_one_which_is_deleted_from_imagekit(): void
    {
        $this->fakeImageKit();
        $category = Category::factory()->withImage()->create(['id_store' => $this->store->id_store]);
        $oldFileId = $category->img_file_id;

        $this->asAdmin()->updateWithFile($category->id_cat, ['image' => UploadedFile::fake()->image('new.png')])
            ->assertOk()
            ->assertJsonPath('data.img_url', self::NEW_URL);

        $this->assertSame(self::NEW_FILE_ID, $category->fresh()->img_file_id);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'DELETE'
            && $request->url() === self::FILES_URL.'/'.$oldFileId);
    }

    public function test_remove_image_clears_the_image_and_deletes_it_from_imagekit(): void
    {
        $this->fakeImageKit();
        $category = Category::factory()->withImage()->create(['id_store' => $this->store->id_store]);
        $oldFileId = $category->img_file_id;

        $this->asAdmin()->patchJson("/api/admin/categories/{$category->id_cat}", ['remove_image' => true])
            ->assertOk()
            ->assertJsonPath('data.img_url', null);

        $this->assertNull($category->fresh()->img_file_id);
        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request): bool => $request->url() === self::FILES_URL.'/'.$oldFileId);
    }

    public function test_an_edit_that_fails_after_the_upload_deletes_the_new_image_and_keeps_the_old_one(): void
    {
        $this->fakeImageKit();
        $category = Category::factory()->withImage()->create(['id_store' => $this->store->id_store]);
        $oldFileId = $category->img_file_id;
        Category::updating(function (Category $category): void {
            DB::table('categories')->insert(['id_store' => $category->id_store, 'category_name' => 'Taken', 'unit' => 'piece']);
        });

        $this->asAdmin()->updateWithFile($category->id_cat, [
            'category_name' => 'Taken',
            'image' => UploadedFile::fake()->image('new.png'),
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['category_name' => ['Category already exists']]);

        $this->assertSame($oldFileId, $category->fresh()->img_file_id);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'DELETE'
            && $request->url() === self::FILES_URL.'/'.self::NEW_FILE_ID);
        Http::assertNotSent(fn (Request $request): bool => $request->url() === self::FILES_URL.'/'.$oldFileId);
    }

    public function test_deleting_a_category_removes_its_products_and_all_their_images(): void
    {
        $this->fakeImageKit();
        $category = Category::factory()->withImage()->create(['id_store' => $this->store->id_store]);
        $withImage = Product::factory()->withImage()->create(['id_cat' => $category->id_cat]);
        $withoutImage = Product::factory()->create(['id_cat' => $category->id_cat]);
        $otherProduct = Product::factory()->withImage()->create();

        $this->asAdmin()->deleteJson("/api/admin/categories/{$category->id_cat}")
            ->assertOk()
            ->assertExactJson(['message' => 'Category deleted.', 'data' => null]);

        $this->assertModelMissing($category);
        $this->assertModelMissing($withImage);
        $this->assertModelMissing($withoutImage);
        $this->assertModelExists($otherProduct);
        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request): bool => $request->url() === self::FILES_URL.'/batch/deleteByFileIds'
            && collect($request['fileIds'])->sort()->values()->all() === collect([$category->img_file_id, $withImage->img_file_id])->sort()->values()->all());
    }

    public function test_deleting_a_category_without_images_sends_nothing_to_imagekit(): void
    {
        Http::fake();
        $category = $this->category();
        Product::factory()->create(['id_cat' => $category->id_cat]);

        $this->asAdmin()->deleteJson("/api/admin/categories/{$category->id_cat}")->assertOk();

        Http::assertNothingSent();
    }

    public function test_another_stores_category_answers_404(): void
    {
        $other = Category::factory()->create(['category_name' => 'Theirs']);

        $this->asAdmin()->patchJson("/api/admin/categories/{$other->id_cat}", ['category_name' => ''])
            ->assertNotFound()
            ->assertExactJson(['message' => 'No category with this ID in your store.']);
        $this->asAdmin()->deleteJson("/api/admin/categories/{$other->id_cat}")
            ->assertNotFound()
            ->assertExactJson(['message' => 'No category with this ID in your store.']);
        $this->asAdmin()->deleteJson('/api/admin/categories/999999')->assertNotFound();

        $this->assertModelExists($other);
        $this->assertSame('Theirs', $other->fresh()->category_name);
    }

    public function test_an_employee_without_manage_inventory_cannot_change_categories(): void
    {
        $category = $this->category();
        $this->asEmployee([Permission::ManageTransaction]);
        $message = ['message' => "You don't have permission to manage inventory."];

        $this->postJson('/api/user/categories', ['category_name' => 'Bakery', 'unit' => 'piece'])->assertForbidden()->assertExactJson($message);
        $this->patchJson("/api/user/categories/{$category->id_cat}", ['unit' => 'kg'])->assertForbidden()->assertExactJson($message);
        $this->deleteJson("/api/user/categories/{$category->id_cat}")->assertForbidden()->assertExactJson($message);
        $this->getJson('/api/user/categories')->assertOk();

        $this->assertModelExists($category);
        $this->assertSame(1, Category::count());
    }

    public function test_an_employee_with_manage_inventory_can_add_edit_and_delete_categories(): void
    {
        Http::fake();
        $this->asEmployee([Permission::ManageInventory]);

        $id = $this->postJson('/api/user/categories', ['category_name' => 'Bakery', 'unit' => 'piece'])
            ->assertCreated()
            ->json('data.id');
        $this->patchJson("/api/user/categories/{$id}", ['unit' => 'loaf'])->assertOk()->assertJsonPath('data.unit', 'loaf');
        $this->deleteJson("/api/user/categories/{$id}")->assertOk();

        $this->assertSame(0, Category::count());
    }

    public function test_a_guest_cannot_change_categories(): void
    {
        $category = $this->category();

        $this->postJson('/api/admin/categories', ['category_name' => 'Bakery', 'unit' => 'piece'])->assertUnauthorized();
        $this->postJson('/api/user/categories', ['category_name' => 'Bakery', 'unit' => 'piece'])->assertUnauthorized();
        $this->deleteJson("/api/user/categories/{$category->id_cat}")->assertUnauthorized();

        $this->assertModelExists($category);
    }
}

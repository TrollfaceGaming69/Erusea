<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductDetail;
use App\Models\Store;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class InventorySchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_inventory_tables_have_the_columns_the_inventory_needs(): void
    {
        $this->assertTrue(Schema::hasColumns('categories', ['id_cat', 'id_store', 'category_name', 'unit', 'img_url', 'img_file_id', 'desc']));
        $this->assertTrue(Schema::hasColumns('products', ['id_product', 'id_store', 'id_cat', 'product_name', 'desc', 'img_url', 'img_file_id']));
        $this->assertTrue(Schema::hasColumns('product_details', ['id_pro_detail', 'id_product', 'price', 'stock', 'measurement_unit']));
    }

    public function test_a_store_category_product_and_detail_chain_saves_and_loads(): void
    {
        $store = Store::factory()->create();
        $category = Category::factory()->create(['id_store' => $store->id_store]);
        $product = Product::factory()
            ->withDetail(['price' => 45000, 'stock' => 20, 'measurement_unit' => 'piece'])
            ->create(['id_cat' => $category->id_cat]);

        $this->assertTrue($product->store->is($store));
        $this->assertTrue($product->category->is($category));
        $this->assertTrue($category->store->is($store));
        $this->assertEquals([$category->id_cat], $store->categories()->pluck('id_cat')->all());
        $this->assertEquals([$product->id_product], $store->products()->pluck('id_product')->all());
        $this->assertEquals([$product->id_product], $category->products()->pluck('id_product')->all());

        $detail = $product->fresh()->detail;
        $this->assertSame('45000.00', $detail->price);
        $this->assertSame(20, $detail->stock);
        $this->assertSame('piece', $detail->measurement_unit);
        $this->assertTrue($detail->product->is($product));
    }

    public function test_a_product_from_the_factory_gets_exactly_one_detail_row(): void
    {
        $product = Product::factory()->create();

        $this->assertSame(1, ProductDetail::where('id_product', $product->id_product)->count());
    }

    public function test_a_product_from_the_factory_is_in_the_same_store_as_its_category(): void
    {
        $category = Category::factory()->create();

        $product = Product::factory()->create(['id_cat' => $category->id_cat]);

        $this->assertSame($category->id_store, $product->id_store);
    }

    public function test_a_detail_row_from_its_own_factory_makes_a_product_without_another_detail(): void
    {
        $detail = ProductDetail::factory()->create();

        $this->assertSame(1, ProductDetail::where('id_product', $detail->id_product)->count());
    }

    public function test_a_product_can_have_only_one_detail_row(): void
    {
        $product = Product::factory()->create();

        $this->assertThrows(
            fn () => ProductDetail::factory()->create(['id_product' => $product->id_product]),
            QueryException::class,
        );
    }

    public function test_a_price_keeps_two_decimals(): void
    {
        $product = Product::factory()->withDetail(['price' => '12500.5'])->create();

        $this->assertSame('12500.50', $product->detail->fresh()->price);
    }

    public function test_a_category_name_is_unique_within_a_store(): void
    {
        $category = Category::factory()->create(['category_name' => 'Bakery']);

        $this->assertThrows(
            fn () => Category::factory()->create(['id_store' => $category->id_store, 'category_name' => 'Bakery']),
            QueryException::class,
        );
    }

    public function test_two_stores_may_use_the_same_category_name(): void
    {
        Category::factory()->count(2)->create(['category_name' => 'Bakery']);

        $this->assertSame(2, Category::where('category_name', 'Bakery')->count());
    }

    public function test_a_category_needs_a_unit(): void
    {
        $store = Store::factory()->create();

        $this->assertThrows(
            fn () => DB::table('categories')->insert(['id_store' => $store->id_store, 'category_name' => 'Bakery']),
            QueryException::class,
        );
    }

    public function test_deleting_a_category_removes_its_products_and_their_details(): void
    {
        $category = Category::factory()->create();
        $product = Product::factory()->create(['id_cat' => $category->id_cat]);
        $detail = $product->detail;
        $otherProduct = Product::factory()->create();

        $category->delete();

        $this->assertModelMissing($product);
        $this->assertModelMissing($detail);
        $this->assertModelExists($otherProduct);
        $this->assertModelExists($otherProduct->detail);
    }

    public function test_deleting_an_admin_removes_their_store_inventory(): void
    {
        $product = Product::factory()->create();
        $category = $product->category;
        $detail = $product->detail;

        Admin::query()->whereKey($product->store->id_admin)->firstOrFail()->delete();

        $this->assertModelMissing($category);
        $this->assertModelMissing($product);
        $this->assertModelMissing($detail);
    }

    public function test_the_image_states_set_an_imagekit_url_and_file_id(): void
    {
        $category = Category::factory()->withImage()->create();
        $product = Product::factory()->withImage()->create();

        $this->assertStringStartsWith('https://ik.imagekit.io/', $category->img_url);
        $this->assertStringContainsString('/Erusea/Categories/', $category->img_url);
        $this->assertNotNull($category->img_file_id);
        $this->assertStringContainsString('/Erusea/Products/', $product->img_url);
        $this->assertNotNull($product->img_file_id);
        $this->assertNull(Category::factory()->create()->img_url);
    }

    public function test_the_demo_seeder_creates_an_inventory_for_the_demo_store(): void
    {
        $this->seed(DatabaseSeeder::class);

        $store = Admin::where('email', 'demo-admin@erusea.test')->firstOrFail()->store;
        $categories = $store->categories()->orderBy('category_name')->get();
        $products = $store->products()->with('detail', 'category')->get();

        $this->assertSame(['Bakery', 'Beverages', 'Noodles'], $categories->pluck('category_name')->all());
        $this->assertSame(['piece', 'bottle', 'pack'], $categories->pluck('unit')->all());
        $this->assertCount(7, $products);
        $this->assertTrue($categories->every(fn (Category $category): bool => $category->img_url === null));

        foreach ($products as $product) {
            $this->assertNotNull($product->detail, "{$product->product_name} has no detail row.");
            $this->assertSame($store->id_store, $product->category->id_store);
            $this->assertSame($product->category->unit, $product->detail->measurement_unit);
            $this->assertNull($product->img_url);
        }

        $stocks = $products->map(fn (Product $product): int => $product->detail->stock);
        $this->assertTrue($stocks->contains(0), 'The demo inventory needs an out-of-stock product.');
        $this->assertTrue($stocks->contains(fn (int $stock): bool => $stock > 0 && $stock <= 5), 'The demo inventory needs an almost-out-of-stock product.');
    }
}

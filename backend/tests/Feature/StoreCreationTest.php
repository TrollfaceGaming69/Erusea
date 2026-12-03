<?php

namespace Tests\Feature;

use App\Enums\Currency;
use App\Enums\StoreCategory;
use App\Models\Admin;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class StoreCreationTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Build a valid store creation request body with optional changes.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function storeDetails(array $overrides = []): array
    {
        return array_merge([
            'store_name' => 'Toko Erusea',
            'store_category' => 'Grocery',
            'currency' => 'IDR',
            'store_code' => 'erusea-123',
        ], $overrides);
    }

    public function test_an_admin_can_create_their_store(): void
    {
        $admin = Admin::factory()->create();

        $response = $this->actingAs($admin, 'admin')->postJson('/api/admin/store', $this->storeDetails());

        $store = Store::sole();

        $response->assertCreated()->assertExactJson([
            'message' => 'Store created.',
            'data' => [
                'id' => $store->id_store,
                'store_name' => 'Toko Erusea',
                'store_code' => 'erusea-123',
                'store_category' => 'Grocery',
                'currency' => 'IDR',
            ],
        ]);
        $this->assertTrue($store->admin->is($admin));
        $this->assertSame(StoreCategory::Grocery, $store->store_category);
        $this->assertSame(Currency::Idr, $store->currency);
    }

    public function test_a_new_admin_can_register_create_their_store_and_see_it_in_their_account(): void
    {
        $this->postJson('/api/admin/register', [
            'name' => 'Budi Santoso',
            'email' => 'budi@erusea.test',
            'password' => 'secret123!',
            'password_confirmation' => 'secret123!',
        ])->assertCreated()->assertJsonPath('data.store', null);

        $this->postJson('/api/admin/store', $this->storeDetails())->assertCreated();

        $this->getJson('/api/admin/me')
            ->assertOk()
            ->assertJsonPath('data.store.store_name', 'Toko Erusea')
            ->assertJsonPath('data.store.store_code', 'erusea-123');
    }

    public function test_spaces_around_the_name_and_code_are_not_saved(): void
    {
        $this->actingAs(Admin::factory()->create(), 'admin')
            ->postJson('/api/admin/store', $this->storeDetails([
                'store_name' => '  Toko Erusea  ',
                'store_code' => '  erusea-123  ',
            ]))
            ->assertCreated()
            ->assertJsonPath('data.store_name', 'Toko Erusea')
            ->assertJsonPath('data.store_code', 'erusea-123');

        $this->assertDatabaseHas('stores', ['store_name' => 'Toko Erusea', 'store_code' => 'erusea-123']);
    }

    /**
     * @param  array<string, string>  $overrides
     */
    #[DataProvider('acceptedStoreDetails')]
    public function test_store_details_that_meet_the_frontend_rules_are_accepted(array $overrides): void
    {
        $response = $this->actingAs(Admin::factory()->create(), 'admin')
            ->postJson('/api/admin/store', $this->storeDetails($overrides))
            ->assertCreated();

        foreach ($overrides as $field => $value) {
            $response->assertJsonPath("data.{$field}", $value);
        }
    }

    /**
     * Boundary lengths, and the inputs the frontend rules explicitly allow.
     *
     * @return array<string, array{array<string, string>}>
     */
    public static function acceptedStoreDetails(): array
    {
        return [
            'a store name with numbers and symbols' => [['store_name' => 'Toko #1 (Erusea) 24/7']],
            'a store code of exactly 8 characters' => [['store_code' => 'eru-1234']],
            'a store code with a space inside and a symbol' => [['store_code' => 'toko erusea #1']],
            'a store code of exactly 255 characters' => [['store_code' => str_repeat('a', 253).'1-']],
        ];
    }

    public function test_every_frontend_category_and_currency_is_accepted(): void
    {
        $currencies = Currency::cases();

        foreach (StoreCategory::cases() as $index => $category) {
            $currency = $currencies[$index % count($currencies)];

            $this->actingAs(Admin::factory()->create(), 'admin')
                ->postJson('/api/admin/store', $this->storeDetails([
                    'store_category' => $category->value,
                    'currency' => $currency->value,
                    'store_code' => "store-{$index}0",
                ]))
                ->assertCreated()
                ->assertJsonPath('data.store_category', $category->value)
                ->assertJsonPath('data.currency', $currency->value);
        }
    }

    public function test_an_empty_form_reports_every_missing_field_with_the_frontend_message(): void
    {
        $this->actingAs(Admin::factory()->create(), 'admin')
            ->postJson('/api/admin/store', [])
            ->assertUnprocessable()
            ->assertJsonPath('errors', [
                'store_name' => ['Store name is required'],
                'store_category' => ['Please select a store category'],
                'currency' => ['Please select a currency'],
                'store_code' => ['Store code is required'],
            ]);

        $this->assertSame(0, Store::count());
    }

    /**
     * @param  array<string, string>  $overrides
     * @param  array<string, string>  $expectedErrors
     */
    #[DataProvider('invalidStoreDetails')]
    public function test_invalid_store_details_are_rejected_with_the_frontend_message(array $overrides, array $expectedErrors): void
    {
        $this->actingAs(Admin::factory()->create(), 'admin')
            ->postJson('/api/admin/store', $this->storeDetails($overrides))
            ->assertUnprocessable()
            ->assertJsonPath('errors', array_map(fn (string $message): array => [$message], $expectedErrors));

        $this->assertSame(0, Store::count());
    }

    /**
     * Each case lists the field that should fail, with its single message.
     *
     * @return array<string, array{array<string, string>, array<string, string>}>
     */
    public static function invalidStoreDetails(): array
    {
        $storeCodeMessage = 'Store code must be at least 8 characters and contain a letter, a number and a special character';

        return [
            'a store name of only spaces' => [['store_name' => '   '], ['store_name' => 'Store name is required']],
            'a store name over 255 characters' => [
                ['store_name' => str_repeat('a', 256)],
                ['store_name' => 'Store name must not be longer than 255 characters'],
            ],
            'an unknown category' => [
                ['store_category' => 'Furniture'],
                ['store_category' => 'Store category must be one of: Grocery, Beverages, Food, Hardware, Electronics, Bakery, Pharmacy, Clothing, Stationery, Other'],
            ],
            'an unsupported currency' => [['currency' => 'EUR'], ['currency' => 'Currency must be one of: USD, IDR']],
            'a store code of 7 characters' => [['store_code' => 'eru-123'], ['store_code' => $storeCodeMessage]],
            'a store code without a letter' => [['store_code' => '1234-5678'], ['store_code' => $storeCodeMessage]],
            'a store code without a number' => [['store_code' => 'erusea-abc'], ['store_code' => $storeCodeMessage]],
            'a store code without a special character' => [['store_code' => 'erusea1234'], ['store_code' => $storeCodeMessage]],
            'a store code whose only symbol is a space' => [['store_code' => 'erusea 123'], ['store_code' => $storeCodeMessage]],
            'a store code that is 8 characters only with trailing spaces' => [['store_code' => 'a1!     '], ['store_code' => $storeCodeMessage]],
            'a store code over 255 characters' => [
                ['store_code' => str_repeat('a', 254).'1-'],
                ['store_code' => 'Store code must not be longer than 255 characters'],
            ],
        ];
    }

    public function test_a_store_code_another_store_uses_is_rejected(): void
    {
        Store::factory()->create(['store_code' => 'erusea-123']);
        $admin = Admin::factory()->create();

        $this->actingAs($admin, 'admin')
            ->postJson('/api/admin/store', $this->storeDetails())
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['store_code' => ['This store code is already taken']]);

        $this->assertFalse($admin->store()->exists());
    }

    public function test_an_admin_who_already_has_a_store_gets_409(): void
    {
        $store = Store::factory()->create();

        $this->actingAs($store->admin, 'admin')
            ->postJson('/api/admin/store', $this->storeDetails())
            ->assertConflict()
            ->assertExactJson(['message' => 'You have already created your store.']);

        $this->assertSame(1, Store::count());
    }

    /**
     * The 409 check runs before validation, so resubmitting the same form
     * says the store exists instead of saying its code is taken.
     */
    public function test_a_resubmitted_or_invalid_form_gets_409_once_the_store_exists(): void
    {
        $this->actingAs(Admin::factory()->create(), 'admin')
            ->postJson('/api/admin/store', $this->storeDetails())
            ->assertCreated();

        $this->postJson('/api/admin/store', $this->storeDetails())->assertConflict();
        $this->postJson('/api/admin/store', [])->assertConflict();
    }

    /**
     * A double-clicked button can send two requests that both pass the checks
     * before either one saves. The listener saves the first request's store
     * at the last moment, so this request's insert hits the unique index.
     */
    public function test_a_double_submitted_form_gets_409_instead_of_a_server_error(): void
    {
        $admin = Admin::factory()->create();

        Store::creating(function () use ($admin): void {
            DB::table('stores')->insert([
                'id_admin' => $admin->id_admin,
                'store_name' => 'Toko Erusea',
                'store_code' => 'erusea-123',
                'currency' => 'IDR',
                'store_category' => 'Grocery',
            ]);
        });

        $this->actingAs($admin, 'admin')
            ->postJson('/api/admin/store', $this->storeDetails())
            ->assertConflict()
            ->assertExactJson(['message' => 'You have already created your store.']);

        $this->assertSame(1, Store::count());
    }

    /**
     * Another admin can save the same code between this request's validation
     * and its insert. The listener does that at the last moment.
     */
    public function test_a_store_code_taken_at_the_last_moment_is_reported_as_taken(): void
    {
        $admin = Admin::factory()->create();
        $otherAdmin = Admin::factory()->create();

        Store::creating(function () use ($otherAdmin): void {
            DB::table('stores')->insert([
                'id_admin' => $otherAdmin->id_admin,
                'store_name' => 'Toko Lain',
                'store_code' => 'erusea-123',
                'currency' => 'USD',
                'store_category' => 'Food',
            ]);
        });

        $this->actingAs($admin, 'admin')
            ->postJson('/api/admin/store', $this->storeDetails())
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['store_code' => ['This store code is already taken']]);

        $this->assertFalse($admin->store()->exists());
    }

    public function test_creating_a_store_requires_an_admin_login(): void
    {
        $this->postJson('/api/admin/store', $this->storeDetails())->assertUnauthorized();

        $this->actingAs(User::factory()->approved()->create(), 'web')
            ->postJson('/api/admin/store', $this->storeDetails())
            ->assertUnauthorized();

        $this->assertDatabaseMissing('stores', ['store_code' => 'erusea-123']);
    }
}

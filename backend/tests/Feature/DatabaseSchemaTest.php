<?php

namespace Tests\Feature;

use App\Enums\Currency;
use App\Enums\EmployeeRole;
use App\Enums\StoreCategory;
use App\Enums\UserStatus;
use App\Models\Admin;
use App\Models\Employee;
use App\Models\Store;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DatabaseSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_admin_store_user_and_employee_chain_saves_and_loads(): void
    {
        $admin = Admin::factory()->create();
        $store = Store::factory()->create(['id_admin' => $admin->id_admin]);
        $user = User::factory()->approved()->create(['id_store' => $store->id_store]);
        $employee = Employee::factory()->create(['id_user' => $user->id_user]);

        $this->assertTrue($admin->store->is($store));
        $this->assertTrue($store->admin->is($admin));
        $this->assertTrue($user->store->is($store));
        $this->assertTrue($user->employee->is($employee));
        $this->assertTrue($employee->user->is($user));
        $this->assertSame($user->email, $employee->fresh()->user->email);
    }

    public function test_employees_link_to_users_instead_of_copying_their_details(): void
    {
        $this->assertTrue(Schema::hasColumns('employees', ['id_employee', 'id_user', 'role', 'phone_num']));

        foreach (['email', 'id_store', 'status'] as $column) {
            $this->assertFalse(Schema::hasColumn('employees', $column), "employees.{$column} should not exist.");
        }
    }

    public function test_admins_users_and_stores_have_the_columns_the_login_flow_needs(): void
    {
        $this->assertTrue(Schema::hasColumns('admins', ['id_admin', 'name', 'email', 'password', 'remember_token']));
        $this->assertFalse(Schema::hasColumn('admins', 'username'));
        $this->assertTrue(Schema::hasColumns('users', ['id_user', 'id_store', 'email', 'status', 'last_seen_at', 'remember_token']));
        $this->assertTrue(Schema::hasColumn('stores', 'id_admin'));
    }

    public function test_an_employee_can_be_saved_before_the_admin_sets_a_role_or_phone(): void
    {
        $employee = Employee::factory()->create()->fresh();

        $this->assertNull($employee->role);
        $this->assertNull($employee->phone_num);
    }

    public function test_new_users_are_pending_until_approved(): void
    {
        $store = Store::factory()->create();

        $user = $store->users()->create([
            'name' => 'Siti Aminah',
            'email' => 'siti@erusea.test',
            'password' => 'secret123!',
        ]);

        $this->assertSame(UserStatus::Pending, $user->status);
        $this->assertSame(UserStatus::Pending, $user->fresh()->status);
        $this->assertFalse($user->isApproved());
    }

    public function test_the_database_defaults_new_users_to_pending(): void
    {
        $store = Store::factory()->create();

        DB::table('users')->insert([
            'id_store' => $store->id_store,
            'name' => 'Raw Insert',
            'email' => 'raw@erusea.test',
            'password' => Hash::make('secret123!'),
        ]);

        $this->assertSame('pending', DB::table('users')->where('email', 'raw@erusea.test')->value('status'));
    }

    public function test_a_store_lists_only_its_own_pending_applicants_and_employees(): void
    {
        $store = Store::factory()->create();
        $otherStore = Store::factory()->create();

        $applicant = User::factory()->create(['id_store' => $store->id_store]);
        $approvedUser = User::factory()->approved()->create(['id_store' => $store->id_store]);
        $employee = Employee::factory()->create(['id_user' => $approvedUser->id_user]);

        User::factory()->create(['id_store' => $otherStore->id_store]);
        Employee::factory()->create([
            'id_user' => User::factory()->approved()->create(['id_store' => $otherStore->id_store])->id_user,
        ]);

        $this->assertEquals([$applicant->id_user], $store->applicants()->pluck('id_user')->all());
        $this->assertEquals([$employee->id_employee], $store->employees()->pluck('employees.id_employee')->all());
    }

    public function test_an_admin_can_own_only_one_store(): void
    {
        $store = Store::factory()->create();

        $this->assertThrows(
            fn () => Store::factory()->create(['id_admin' => $store->id_admin]),
            QueryException::class,
        );
    }

    public function test_admin_emails_must_be_unique(): void
    {
        Admin::factory()->create(['email' => 'budi@erusea.test']);

        $this->assertThrows(
            fn () => Admin::factory()->create(['email' => 'budi@erusea.test']),
            QueryException::class,
        );
    }

    public function test_user_emails_must_be_unique(): void
    {
        User::factory()->create(['email' => 'siti@erusea.test']);

        $this->assertThrows(
            fn () => User::factory()->create(['email' => 'siti@erusea.test']),
            QueryException::class,
        );
    }

    public function test_a_user_can_have_only_one_employee_record(): void
    {
        $employee = Employee::factory()->create();

        $this->assertThrows(
            fn () => Employee::factory()->create(['id_user' => $employee->id_user]),
            QueryException::class,
        );
    }

    public function test_an_admin_and_an_employee_may_use_the_same_email(): void
    {
        $admin = Admin::factory()->create(['email' => 'budi@erusea.test']);
        $user = User::factory()->create(['email' => 'budi@erusea.test']);

        $this->assertModelExists($admin);
        $this->assertModelExists($user);
    }

    public function test_two_admins_may_share_a_name(): void
    {
        Admin::factory()->count(2)->create(['name' => 'Budi Santoso']);

        $this->assertSame(2, Admin::where('name', 'Budi Santoso')->count());
    }

    public function test_deleting_an_admin_removes_their_store_and_everyone_in_it(): void
    {
        $employee = Employee::factory()->create();
        $employeeUser = $employee->user;
        $store = $employeeUser->store;
        $applicant = User::factory()->create(['id_store' => $store->id_store]);
        $otherEmployee = Employee::factory()->create();

        $store->admin->delete();

        $this->assertModelMissing($store);
        $this->assertModelMissing($employeeUser);
        $this->assertModelMissing($employee);
        $this->assertModelMissing($applicant);
        $this->assertModelExists($otherEmployee);
    }

    public function test_a_user_is_active_for_five_minutes_after_their_last_request(): void
    {
        $this->freezeTime();
        $user = User::factory()->approved()->lastSeen(now())->create();

        $this->travel(4)->minutes();
        $this->assertTrue($user->isActive());

        $this->travel(2)->minutes();
        $this->assertFalse($user->isActive());
    }

    public function test_a_user_who_has_never_made_a_request_is_inactive(): void
    {
        $this->assertFalse(User::factory()->approved()->create()->isActive());
    }

    public function test_enum_columns_store_the_values_the_frontend_uses(): void
    {
        $this->assertSame(
            ['Grocery', 'Beverages', 'Food', 'Hardware', 'Electronics', 'Bakery', 'Pharmacy', 'Clothing', 'Stationery', 'Other'],
            array_map(fn (StoreCategory $category): string => $category->value, StoreCategory::cases()),
        );
        $this->assertSame(['USD', 'IDR'], array_map(fn (Currency $currency): string => $currency->value, Currency::cases()));
        $this->assertSame(
            ['Cashier', 'Stock Keeper', 'Manager'],
            array_map(fn (EmployeeRole $role): string => $role->value, EmployeeRole::cases()),
        );

        $store = Store::factory()->create(['currency' => Currency::Idr, 'store_category' => StoreCategory::Electronics]);
        $employee = Employee::factory()->withRole(EmployeeRole::StockKeeper)->create();

        $this->assertSame(Currency::Idr, $store->fresh()->currency);
        $this->assertSame(StoreCategory::Electronics, $store->fresh()->store_category);
        $this->assertSame(EmployeeRole::StockKeeper, $employee->fresh()->role);
        $this->assertSame('IDR', DB::table('stores')->where('id_store', $store->id_store)->value('currency'));
        $this->assertSame('Stock Keeper', DB::table('employees')->where('id_employee', $employee->id_employee)->value('role'));
    }

    public function test_factory_store_codes_pass_the_store_code_rule(): void
    {
        foreach (Store::factory()->count(20)->make() as $store) {
            $code = trim($store->store_code);

            $this->assertGreaterThanOrEqual(8, strlen($code), "{$code} is shorter than 8 characters.");
            $this->assertMatchesRegularExpression('/[a-zA-Z]/', $code);
            $this->assertMatchesRegularExpression('/\d/', $code);
            $this->assertMatchesRegularExpression('/[^a-zA-Z\d\s]/', $code);
        }
    }

    public function test_the_demo_seeder_creates_a_store_with_an_employee_and_an_applicant(): void
    {
        $this->seed(DatabaseSeeder::class);

        $admin = Admin::where('email', 'demo-admin@erusea.test')->firstOrFail();
        $store = $admin->store;

        $this->assertSame('demo-1234', $store->store_code);
        $this->assertTrue(Hash::check('secret123!', $admin->password));
        $this->assertSame(['demo-applicant@erusea.test'], $store->applicants()->pluck('email')->all());
        $this->assertSame(
            ['demo-employee@erusea.test'],
            $store->employees()->with('user')->get()->map(fn (Employee $employee): string => $employee->user->email)->all(),
        );
    }
}

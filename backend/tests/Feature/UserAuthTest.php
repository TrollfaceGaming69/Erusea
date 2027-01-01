<?php

namespace Tests\Feature;

use App\Enums\Currency;
use App\Enums\EmployeeRole;
use App\Enums\StoreCategory;
use App\Models\Admin;
use App\Models\Employee;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class UserAuthTest extends TestCase
{
    use RefreshDatabase;

    /**
     * The store whose code the employees in these tests register with.
     */
    private Store $store;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create([
            'store_name' => 'Toko Erusea',
            'store_code' => 'erusea-123',
            'store_category' => StoreCategory::Grocery,
            'currency' => Currency::Idr,
        ]);
    }

    /**
     * Build a valid employee registration request body with optional changes.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function registration(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Siti Aminah',
            'email' => 'siti@erusea.test',
            'password' => 'secret123!',
            'password_confirmation' => 'secret123!',
            'store_code' => 'erusea-123',
        ], $overrides);
    }

    /**
     * Create an employee of the test store whom the admin has approved and
     * given a role and phone number.
     *
     * @param  array<string, mixed>  $attributes
     */
    private function approvedEmployee(array $attributes = []): User
    {
        $user = User::factory()->approved()->create(array_merge([
            'id_store' => $this->store->id_store,
            'email' => 'siti@erusea.test',
            'password' => 'secret123!',
        ], $attributes));

        Employee::factory()->withRole(EmployeeRole::Cashier)->create([
            'id_user' => $user->id_user,
            'phone_num' => '+62 812-3456-789',
        ]);

        return $user;
    }

    /**
     * The test store as the API returns it.
     *
     * @return array<string, mixed>
     */
    private function expectedStore(): array
    {
        return [
            'id' => $this->store->id_store,
            'store_name' => 'Toko Erusea',
            'store_code' => 'erusea-123',
            'store_category' => 'Grocery',
            'currency' => 'IDR',
        ];
    }

    public function test_an_employee_can_register_with_a_store_code_and_waits_for_approval(): void
    {
        $response = $this->postJson('/api/user/register', $this->registration());

        $user = User::sole();

        $response->assertCreated()->assertExactJson([
            'message' => 'Registration received. The store admin needs to approve your account before you can log in.',
            'data' => [
                'id' => $user->id_user,
                'name' => 'Siti Aminah',
                'email' => 'siti@erusea.test',
                'status' => 'pending',
                'role' => null,
                'phone_num' => null,
                'permissions' => [],
                'store' => $this->expectedStore(),
            ],
        ]);
        $this->assertTrue($user->store->is($this->store));
        $this->assertFalse($user->isApproved());
        $this->assertNull($user->employee);
        $this->assertTrue(Hash::check('secret123!', $user->password));
        $this->assertGuest('web');
        $this->getJson('/api/user/me')->assertUnauthorized();
    }

    public function test_spaces_around_the_store_code_are_ignored(): void
    {
        $this->postJson('/api/user/register', $this->registration(['store_code' => '  erusea-123  ']))
            ->assertCreated()
            ->assertJsonPath('data.store.id', $this->store->id_store);
    }

    public function test_registration_needs_the_code_of_an_existing_store(): void
    {
        $this->postJson('/api/user/register', $this->registration(['store_code' => '']))
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['store_code' => ['Verification code is required']]);

        $this->postJson('/api/user/register', $this->registration(['store_code' => 'erusea-999']))
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['store_code' => ['No store uses this code']]);

        $this->assertSame(0, User::count());
    }

    public function test_registration_uses_the_same_name_email_and_password_rules_as_admins(): void
    {
        $this->postJson('/api/user/register', $this->registration([
            'name' => 'Siti 2',
            'email' => 'siti.erusea.test',
            'password' => 'short1!',
            'password_confirmation' => 'short2!',
        ]))
            ->assertUnprocessable()
            ->assertJsonPath('errors', [
                'name' => ['Name must consist of characters only'],
                'email' => ['Please enter a valid email address'],
                'password' => ['Password must be 8 characters long and must contain a number and a special character'],
                'password_confirmation' => ['Passwords do not match'],
            ]);

        $this->assertSame(0, User::count());
    }

    public function test_an_email_already_used_by_an_employee_is_rejected_in_any_letter_case(): void
    {
        User::factory()->create(['email' => 'siti@erusea.test']);

        $this->postJson('/api/user/register', $this->registration(['email' => 'SITI@erusea.test']))
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['email' => ['This email is already registered']]);

        $this->assertSame(1, User::count());
    }

    public function test_an_email_used_by_an_admin_can_still_register_as_an_employee(): void
    {
        Admin::factory()->create(['email' => 'siti@erusea.test']);

        $this->postJson('/api/user/register', $this->registration())->assertCreated();
    }

    /**
     * A double-clicked button can send two registrations that both pass
     * validation before either one saves. The listener saves the first one
     * at the last moment, so this request's insert hits the unique index.
     */
    public function test_a_double_submitted_registration_is_reported_as_a_taken_email(): void
    {
        User::creating(function (): void {
            DB::table('users')->insert([
                'id_store' => $this->store->id_store,
                'name' => 'Siti Aminah',
                'email' => 'siti@erusea.test',
                'password' => Hash::make('secret123!'),
            ]);
        });

        $this->postJson('/api/user/register', $this->registration())
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['email' => ['This email is already registered']]);

        $this->assertSame(1, User::count());
    }

    public function test_a_pending_employee_cannot_log_in_until_the_admin_approves_them(): void
    {
        $this->postJson('/api/user/register', $this->registration())->assertCreated();

        $this->postJson('/api/user/login', ['email' => 'siti@erusea.test', 'password' => 'secret123!'])
            ->assertForbidden()
            ->assertExactJson(['message' => "Your account is waiting for the store admin's approval."]);

        $this->assertGuest('web');
        $this->assertNull(User::sole()->last_seen_at);
    }

    public function test_a_wrong_password_does_not_reveal_that_an_account_is_pending(): void
    {
        User::factory()->create([
            'id_store' => $this->store->id_store,
            'email' => 'siti@erusea.test',
            'password' => 'secret123!',
        ]);

        $this->postJson('/api/user/login', ['email' => 'siti@erusea.test', 'password' => 'wrong-password1!'])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['email' => ['The email or password is incorrect']]);

        $this->postJson('/api/user/login', ['email' => 'nobody@erusea.test', 'password' => 'secret123!'])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['email' => ['The email or password is incorrect']]);
    }

    public function test_an_approved_employee_can_log_in_and_gets_their_role_and_store(): void
    {
        $this->freezeTime();
        $user = $this->approvedEmployee();

        $this->postJson('/api/user/login', ['email' => 'siti@erusea.test', 'password' => 'secret123!'])
            ->assertOk()
            ->assertExactJson([
                'message' => 'Logged in.',
                'data' => [
                    'id' => $user->id_user,
                    'name' => $user->name,
                    'email' => 'siti@erusea.test',
                    'status' => 'approved',
                    'role' => 'Cashier',
                    'phone_num' => '+62 812-3456-789',
                    'permissions' => [],
                    'store' => $this->expectedStore(),
                ],
            ]);

        $this->assertAuthenticatedAs($user, 'web');
        $this->assertGuest('admin');
        $this->assertSame(now()->toDateTimeString(), $user->fresh()->last_seen_at->toDateTimeString());
        $this->assertTrue($user->fresh()->isActive());
    }

    public function test_an_admin_account_cannot_log_in_as_an_employee(): void
    {
        Admin::factory()->create(['email' => 'budi@erusea.test', 'password' => 'secret123!']);

        $this->postJson('/api/user/login', ['email' => 'budi@erusea.test', 'password' => 'secret123!'])
            ->assertUnprocessable();

        $this->assertGuest('web');
        $this->assertGuest('admin');
    }

    public function test_remember_me_sets_a_cookie_that_keeps_the_employee_logged_in(): void
    {
        $this->approvedEmployee();

        $this->postJson('/api/user/login', ['email' => 'siti@erusea.test', 'password' => 'secret123!', 'remember' => true])
            ->assertOk()
            ->assertCookie(Auth::guard('web')->getRecallerName());
    }

    public function test_me_returns_the_employee_with_their_role_phone_and_store(): void
    {
        $user = $this->approvedEmployee();

        $this->actingAs($user, 'web')
            ->getJson('/api/user/me')
            ->assertOk()
            ->assertJsonPath('message', 'Logged in as an employee.')
            ->assertJsonPath('data.id', $user->id_user)
            ->assertJsonPath('data.role', 'Cashier')
            ->assertJsonPath('data.phone_num', '+62 812-3456-789')
            ->assertJsonPath('data.store', $this->expectedStore())
            ->assertJsonMissingPath('data.password')
            ->assertJsonMissingPath('data.remember_token');
    }

    public function test_me_and_logout_require_an_employee_login(): void
    {
        $this->getJson('/api/user/me')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'You need to log in as an employee first.');

        $this->postJson('/api/user/logout')->assertUnauthorized();

        $this->actingAs(Admin::factory()->create(), 'admin')
            ->getJson('/api/user/me')
            ->assertUnauthorized();
    }

    public function test_a_pending_account_cannot_use_employee_endpoints(): void
    {
        $user = User::factory()->create(['id_store' => $this->store->id_store]);

        $this->actingAs($user, 'web')
            ->getJson('/api/user/me')
            ->assertForbidden()
            ->assertExactJson(['message' => "Your account is waiting for the store admin's approval."]);
    }

    public function test_requests_keep_the_employee_active_without_writing_on_every_request(): void
    {
        $this->freezeTime();
        $user = $this->approvedEmployee(['last_seen_at' => now()]);
        $firstSeenAt = $user->fresh()->last_seen_at->toDateTimeString();
        $updatedAt = $user->fresh()->updated_at->toDateTimeString();

        $this->travel(30)->seconds();
        $this->actingAs($user, 'web')->getJson('/api/user/me')->assertOk();
        $this->assertSame($firstSeenAt, $user->fresh()->last_seen_at->toDateTimeString());

        $this->travel(2)->minutes();
        $this->getJson('/api/user/me')->assertOk();
        $this->assertSame(now()->toDateTimeString(), $user->fresh()->last_seen_at->toDateTimeString());
        $this->assertSame($updatedAt, $user->fresh()->updated_at->toDateTimeString());
    }

    public function test_logout_ends_the_session_and_shows_the_employee_as_inactive_straight_away(): void
    {
        $user = $this->approvedEmployee();
        $this->postJson('/api/user/login', ['email' => 'siti@erusea.test', 'password' => 'secret123!'])->assertOk();
        $this->assertTrue($user->fresh()->isActive());

        $this->postJson('/api/user/logout')
            ->assertOk()
            ->assertExactJson(['message' => 'Logged out.', 'data' => null]);

        $this->assertGuest('web');
        $this->assertNull($user->fresh()->last_seen_at);
        $this->assertFalse($user->fresh()->isActive());
        $this->getJson('/api/user/me')->assertUnauthorized();
    }

    public function test_requests_without_a_referer_header_get_a_hint_instead_of_a_session(): void
    {
        $this->withoutHeader('Referer')
            ->postJson('/api/user/register', $this->registration())
            ->assertBadRequest();

        $this->assertSame(0, User::count());
    }

    public function test_register_and_login_allow_ten_attempts_per_minute_for_each_email(): void
    {
        $this->freezeTime();
        $wrongLogin = ['email' => 'siti@erusea.test', 'password' => 'wrong-password1!'];

        for ($attempt = 1; $attempt <= 10; $attempt++) {
            $this->postJson('/api/user/login', $wrongLogin)->assertUnprocessable();
        }

        $this->postJson('/api/user/login', $wrongLogin)->assertTooManyRequests();
        $this->postJson('/api/user/register', $this->registration())->assertTooManyRequests();
    }

    public function test_changing_ip_address_does_not_get_past_twenty_attempts_per_minute_for_each_email(): void
    {
        $this->freezeTime();
        $wrongLogin = ['email' => 'siti@erusea.test', 'password' => 'wrong-password1!'];

        for ($attempt = 1; $attempt <= 20; $attempt++) {
            $this->withHeader('X-Forwarded-For', "203.0.113.{$attempt}")
                ->postJson('/api/user/login', $wrongLogin)
                ->assertUnprocessable();
        }

        $this->withHeader('X-Forwarded-For', '203.0.113.99');

        $this->postJson('/api/user/login', $wrongLogin)->assertTooManyRequests();
        $this->postJson('/api/user/register', $this->registration())->assertTooManyRequests();
    }
}

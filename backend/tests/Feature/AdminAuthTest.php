<?php

namespace Tests\Feature;

use App\Enums\Currency;
use App\Enums\StoreCategory;
use App\Models\Admin;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AdminAuthTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Build a valid registration request body with optional changes.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function registration(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Budi Santoso',
            'email' => 'budi@erusea.test',
            'password' => 'secret123!',
            'password_confirmation' => 'secret123!',
        ], $overrides);
    }

    public function test_an_admin_can_register_and_is_logged_in_straight_away(): void
    {
        $response = $this->postJson('/api/admin/register', $this->registration());

        $admin = Admin::sole();

        $response->assertCreated()->assertExactJson([
            'message' => 'Admin account created.',
            'data' => [
                'id' => $admin->id_admin,
                'name' => 'Budi Santoso',
                'email' => 'budi@erusea.test',
                'store' => null,
            ],
        ]);
        $this->assertAuthenticatedAs($admin, 'admin');
        $this->assertGuest('web');
    }

    public function test_the_password_is_stored_hashed(): void
    {
        $this->postJson('/api/admin/register', $this->registration())->assertCreated();

        $storedPassword = Admin::sole()->password;

        $this->assertNotSame('secret123!', $storedPassword);
        $this->assertTrue(Hash::check('secret123!', $storedPassword));
    }

    public function test_registration_saves_the_email_in_lowercase(): void
    {
        $this->postJson('/api/admin/register', $this->registration(['email' => 'Budi@Erusea.TEST']))
            ->assertCreated()
            ->assertJsonPath('data.email', 'budi@erusea.test');
    }

    public function test_an_email_already_used_by_an_admin_is_rejected_in_any_letter_case(): void
    {
        Admin::factory()->create(['email' => 'budi@erusea.test']);

        $this->postJson('/api/admin/register', $this->registration(['email' => 'BUDI@erusea.test']))
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['email' => ['This email is already registered']]);

        $this->assertSame(1, Admin::count());
        $this->assertGuest('admin');
    }

    public function test_an_email_used_by_an_employee_can_still_register_as_an_admin(): void
    {
        User::factory()->create(['email' => 'budi@erusea.test']);

        $this->postJson('/api/admin/register', $this->registration())->assertCreated();
    }

    /**
     * A double-clicked button can send two registrations that both pass
     * validation before either one saves. The listener saves the first one
     * at the last moment, so this request's insert hits the unique index.
     */
    public function test_a_double_submitted_registration_is_reported_as_a_taken_email(): void
    {
        Admin::creating(function (): void {
            DB::table('admins')->insert([
                'name' => 'Budi Santoso',
                'email' => 'budi@erusea.test',
                'password' => Hash::make('secret123!'),
            ]);
        });

        $this->postJson('/api/admin/register', $this->registration())
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['email' => ['This email is already registered']]);

        $this->assertSame(1, Admin::count());
        $this->assertGuest('admin');
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @param  array<string, string>  $expectedErrors
     */
    #[DataProvider('invalidRegistrations')]
    public function test_registration_rejects_invalid_input_with_the_frontend_message(array $overrides, array $expectedErrors): void
    {
        $this->postJson('/api/admin/register', $this->registration($overrides))
            ->assertUnprocessable()
            ->assertJsonPath('errors', array_map(fn (string $message): array => [$message], $expectedErrors));

        $this->assertSame(0, Admin::count());
        $this->assertGuest('admin');
    }

    /**
     * Each case lists every field that should fail, with its single message.
     *
     * @return array<string, array{array<string, mixed>, array<string, string>}>
     */
    public static function invalidRegistrations(): array
    {
        $passwordMessage = 'Password must be 8 characters long and must contain a number and a special character';
        $password = fn (string $value): array => ['password' => $value, 'password_confirmation' => $value];

        return [
            'missing name' => [['name' => ''], ['name' => 'Name is required']],
            'name with a number' => [['name' => 'Budi 2'], ['name' => 'Name must consist of characters only']],
            'name with a symbol' => [['name' => 'Budi_Santoso'], ['name' => 'Name must consist of characters only']],
            'name over 255 characters' => [['name' => str_repeat('a', 256)], ['name' => 'Name must not be longer than 255 characters']],
            'missing email' => [['email' => ''], ['email' => 'Email is required']],
            'email without an @' => [['email' => 'budi.erusea.test'], ['email' => 'Please enter a valid email address']],
            'email without a dot in the domain' => [['email' => 'budi@erusea'], ['email' => 'Please enter a valid email address']],
            'missing password' => [
                ['password' => '', 'password_confirmation' => ''],
                ['password' => 'Password is required', 'password_confirmation' => 'Please confirm your password'],
            ],
            'password under 8 characters' => [$password('secr3t!'), ['password' => $passwordMessage]],
            'password without a number' => [$password('secretpass!'), ['password' => $passwordMessage]],
            'password without a special character' => [$password('secret1234'), ['password' => $passwordMessage]],
            'password whose only symbol the frontend does not accept' => [$password('secret123`'), ['password' => $passwordMessage]],
            'password over 72 characters' => [
                $password(str_repeat('a', 71).'1!'),
                ['password' => 'Password must not be longer than 72 characters'],
            ],
            'missing confirmation' => [['password_confirmation' => ''], ['password_confirmation' => 'Please confirm your password']],
            'confirmation that does not match' => [['password_confirmation' => 'secret123?'], ['password_confirmation' => 'Passwords do not match']],
        ];
    }

    #[DataProvider('acceptedPasswords')]
    public function test_registration_accepts_passwords_that_meet_the_frontend_rule(string $password): void
    {
        $this->postJson('/api/admin/register', $this->registration([
            'password' => $password,
            'password_confirmation' => $password,
        ]))->assertCreated();
    }

    /**
     * Boundary lengths, plus the special characters that are hardest to get
     * right in a regular expression.
     *
     * @return array<string, array{string}>
     */
    public static function acceptedPasswords(): array
    {
        return [
            'exactly 8 characters' => ['secret1!'],
            'exactly 72 characters' => [str_repeat('a', 70).'1!'],
            'a backslash' => ['secret1\\'],
            'a double quote' => ['secret1"'],
            'a single quote' => ["secret1'"],
            'a slash' => ['secret1/'],
            'a closing square bracket' => ['secret1]'],
            'a hyphen' => ['secret1-'],
            'a pipe' => ['secret1|'],
        ];
    }

    public function test_an_admin_can_log_in_with_their_email_and_password(): void
    {
        $admin = Admin::factory()->create(['email' => 'budi@erusea.test', 'password' => 'secret123!']);

        $this->postJson('/api/admin/login', ['email' => 'budi@erusea.test', 'password' => 'secret123!'])
            ->assertOk()
            ->assertJsonPath('message', 'Logged in.')
            ->assertJsonPath('data.id', $admin->id_admin)
            ->assertJsonPath('data.store', null)
            ->assertJsonMissingPath('data.password')
            ->assertJsonMissingPath('data.remember_token');

        $this->assertAuthenticatedAs($admin, 'admin');
    }

    public function test_login_ignores_the_letter_case_of_the_email(): void
    {
        $admin = Admin::factory()->create(['email' => 'budi@erusea.test', 'password' => 'secret123!']);

        $this->postJson('/api/admin/login', ['email' => 'Budi@Erusea.TEST', 'password' => 'secret123!'])->assertOk();

        $this->assertAuthenticatedAs($admin, 'admin');
    }

    public function test_login_returns_the_admins_store_once_they_have_one(): void
    {
        $admin = Admin::factory()->create(['email' => 'budi@erusea.test', 'password' => 'secret123!']);
        $store = Store::factory()->create([
            'id_admin' => $admin->id_admin,
            'store_name' => 'Toko Erusea',
            'store_code' => 'erusea-123',
            'store_category' => StoreCategory::Grocery,
            'currency' => Currency::Idr,
        ]);

        $this->postJson('/api/admin/login', ['email' => 'budi@erusea.test', 'password' => 'secret123!'])
            ->assertOk()
            ->assertJsonPath('data.store', [
                'id' => $store->id_store,
                'store_name' => 'Toko Erusea',
                'store_code' => 'erusea-123',
                'store_category' => 'Grocery',
                'currency' => 'IDR',
            ]);
    }

    public function test_a_wrong_password_is_rejected(): void
    {
        Admin::factory()->create(['email' => 'budi@erusea.test', 'password' => 'secret123!']);

        $this->postJson('/api/admin/login', ['email' => 'budi@erusea.test', 'password' => 'wrong-password1!'])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['email' => ['The email or password is incorrect']]);

        $this->assertGuest('admin');
    }

    public function test_an_unknown_email_gets_the_same_message_as_a_wrong_password(): void
    {
        $this->postJson('/api/admin/login', ['email' => 'nobody@erusea.test', 'password' => 'secret123!'])
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['email' => ['The email or password is incorrect']]);
    }

    public function test_an_employee_account_cannot_log_in_as_an_admin(): void
    {
        User::factory()->approved()->create(['email' => 'siti@erusea.test', 'password' => 'secret123!']);

        $this->postJson('/api/admin/login', ['email' => 'siti@erusea.test', 'password' => 'secret123!'])
            ->assertUnprocessable();

        $this->assertGuest('admin');
        $this->assertGuest('web');
    }

    public function test_login_requires_an_email_and_a_password(): void
    {
        $this->postJson('/api/admin/login', [])
            ->assertUnprocessable()
            ->assertJsonPath('errors', [
                'email' => ['Email is required'],
                'password' => ['Password is required'],
            ]);
    }

    public function test_remember_me_sets_a_cookie_that_keeps_the_admin_logged_in(): void
    {
        Admin::factory()->create(['email' => 'budi@erusea.test', 'password' => 'secret123!']);

        $this->postJson('/api/admin/login', ['email' => 'budi@erusea.test', 'password' => 'secret123!', 'remember' => true])
            ->assertOk()
            ->assertCookie(Auth::guard('admin')->getRecallerName());
    }

    public function test_without_remember_me_no_remember_cookie_is_set(): void
    {
        Admin::factory()->create(['email' => 'budi@erusea.test', 'password' => 'secret123!']);

        $this->postJson('/api/admin/login', ['email' => 'budi@erusea.test', 'password' => 'secret123!'])
            ->assertOk()
            ->assertCookieMissing(Auth::guard('admin')->getRecallerName());
    }

    public function test_me_returns_the_logged_in_admin(): void
    {
        $admin = Admin::factory()->create();

        $this->actingAs($admin, 'admin')
            ->getJson('/api/admin/me')
            ->assertOk()
            ->assertJsonPath('data.id', $admin->id_admin)
            ->assertJsonPath('data.email', $admin->email);
    }

    public function test_me_and_logout_require_an_admin_login(): void
    {
        $this->getJson('/api/admin/me')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'You need to log in as an admin first.');

        $this->postJson('/api/admin/logout')->assertUnauthorized();
    }

    public function test_a_logged_in_employee_cannot_use_admin_endpoints(): void
    {
        $this->actingAs(User::factory()->approved()->create(), 'web')
            ->getJson('/api/admin/me')
            ->assertUnauthorized();
    }

    public function test_logout_ends_the_admin_session(): void
    {
        $this->postJson('/api/admin/register', $this->registration())->assertCreated();

        $this->postJson('/api/admin/logout')
            ->assertOk()
            ->assertExactJson(['message' => 'Logged out.', 'data' => null]);

        $this->assertGuest('admin');
        $this->getJson('/api/admin/me')->assertUnauthorized();
    }

    public function test_requests_without_a_referer_header_get_a_hint_instead_of_a_session(): void
    {
        $this->withoutHeader('Referer')
            ->postJson('/api/admin/register', $this->registration())
            ->assertBadRequest()
            ->assertJsonPath('message', 'This endpoint needs a login session. Send a Referer header from the frontend, such as Referer: http://localhost:5173.');

        $this->assertSame(0, Admin::count());
    }

    public function test_requests_from_other_sites_are_rejected(): void
    {
        Admin::factory()->create(['email' => 'budi@erusea.test', 'password' => 'secret123!']);

        $this->withHeader('Referer', 'https://example.com/')
            ->postJson('/api/admin/login', ['email' => 'budi@erusea.test', 'password' => 'secret123!'])
            ->assertBadRequest();

        $this->assertGuest('admin');
    }

    public function test_register_and_login_allow_ten_attempts_per_minute_for_each_email(): void
    {
        $this->freezeTime();
        $wrongLogin = ['email' => 'budi@erusea.test', 'password' => 'wrong-password1!'];

        for ($attempt = 1; $attempt <= 10; $attempt++) {
            $this->postJson('/api/admin/login', $wrongLogin)->assertUnprocessable();
        }

        $this->postJson('/api/admin/login', $wrongLogin)->assertTooManyRequests();
        $this->postJson('/api/admin/register', $this->registration())->assertTooManyRequests();
        $this->postJson('/api/admin/login', ['email' => 'siti@erusea.test', 'password' => 'wrong-password1!'])
            ->assertUnprocessable();

        $this->travel(61)->seconds();

        $this->postJson('/api/admin/login', $wrongLogin)->assertUnprocessable();
    }

    public function test_changing_ip_address_does_not_get_past_twenty_attempts_per_minute_for_each_email(): void
    {
        $this->freezeTime();
        $wrongLogin = ['email' => 'budi@erusea.test', 'password' => 'wrong-password1!'];

        for ($attempt = 1; $attempt <= 20; $attempt++) {
            $this->withHeader('X-Forwarded-For', "203.0.113.{$attempt}")
                ->postJson('/api/admin/login', $wrongLogin)
                ->assertUnprocessable();
        }

        $this->withHeader('X-Forwarded-For', '203.0.113.99');

        $this->postJson('/api/admin/login', $wrongLogin)->assertTooManyRequests();
        $this->postJson('/api/admin/login', ['email' => 'siti@erusea.test', 'password' => 'wrong-password1!'])
            ->assertUnprocessable();

        $this->travel(61)->seconds();

        $this->postJson('/api/admin/login', $wrongLogin)->assertUnprocessable();
    }

    public function test_admin_logout_preserves_an_active_employee_session(): void
    {
        $admin = Admin::factory()->create();
        $user = User::factory()->create();

        $this->actingAs($admin, 'admin');
        $this->actingAs($user, 'web');

        $this->postJson('/api/admin/logout')->assertOk();

        $this->assertGuest('admin');
        $this->assertAuthenticatedAs($user, 'web');
    }
}

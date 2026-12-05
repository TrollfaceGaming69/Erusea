<?php

namespace Tests\Feature;

use App\Enums\EmployeeRole;
use App\Models\Admin;
use App\Models\Employee;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class EmployeeManagementTest extends TestCase
{
    use RefreshDatabase;

    /**
     * The store whose employees these tests manage.
     */
    private Store $store;

    /**
     * The admin who owns the store.
     */
    private Admin $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create(['store_code' => 'erusea-123']);
        $this->admin = $this->store->admin;
    }

    /**
     * Create an approved employee of the test store.
     *
     * @param  array<string, mixed>  $userAttributes
     * @param  array<string, mixed>  $employeeAttributes
     */
    private function employee(array $userAttributes = [], array $employeeAttributes = []): Employee
    {
        $user = User::factory()->approved()->create(array_merge(['id_store' => $this->store->id_store], $userAttributes));

        return Employee::factory()->create(array_merge(['id_user' => $user->id_user], $employeeAttributes));
    }

    public function test_an_admin_sees_their_stores_employees_with_details_read_from_their_accounts(): void
    {
        $newcomer = $this->employee(['name' => 'Rina Wati', 'email' => 'rina@erusea.test']);
        $cashier = $this->employee(
            ['name' => 'Siti Aminah', 'email' => 'siti@erusea.test'],
            ['role' => EmployeeRole::Cashier, 'phone_num' => '+62 812-3456-789', 'created_at' => now()->subDays(2)],
        );
        Employee::factory()->create();
        User::factory()->create(['id_store' => $this->store->id_store]);

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/employees')
            ->assertOk()
            ->assertExactJson([
                'message' => 'Employees of your store.',
                'data' => [
                    [
                        'id' => $cashier->id_employee,
                        'name' => 'Siti Aminah',
                        'email' => 'siti@erusea.test',
                        'role' => 'Cashier',
                        'phone_num' => '+62 812-3456-789',
                        'status' => 'Inactive',
                        'joined_at' => $cashier->created_at->toJSON(),
                        'shifts' => [],
                        'permissions' => [],
                        'attendance' => [],
                    ],
                    [
                        'id' => $newcomer->id_employee,
                        'name' => 'Rina Wati',
                        'email' => 'rina@erusea.test',
                        'role' => null,
                        'phone_num' => null,
                        'status' => 'Inactive',
                        'joined_at' => $newcomer->created_at->toJSON(),
                        'shifts' => [],
                        'permissions' => [],
                        'attendance' => [],
                    ],
                ],
            ]);
    }

    public function test_the_status_shows_who_made_a_request_in_the_last_five_minutes(): void
    {
        $this->freezeTime();
        $this->employee(['name' => 'Seen Four Minutes Ago', 'last_seen_at' => now()->subMinutes(4)]);
        $this->employee(['name' => 'Seen Six Minutes Ago', 'last_seen_at' => now()->subMinutes(6)]);
        $this->employee(['name' => 'Never Logged In']);

        $response = $this->actingAs($this->admin, 'admin')->getJson('/api/admin/employees')->assertOk();

        $this->assertSame(
            ['Seen Four Minutes Ago' => 'Active', 'Seen Six Minutes Ago' => 'Inactive', 'Never Logged In' => 'Inactive'],
            collect($response->json('data'))->pluck('status', 'name')->all(),
        );
    }

    public function test_the_list_shows_an_employees_current_email_after_it_changes(): void
    {
        $employee = $this->employee(['email' => 'siti@erusea.test']);
        $employee->user->update(['email' => 'siti.aminah@erusea.test']);

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/employees')
            ->assertOk()
            ->assertJsonPath('data.0.email', 'siti.aminah@erusea.test');
    }

    public function test_an_admin_can_set_an_employees_role_and_phone_number(): void
    {
        $employee = $this->employee(['name' => 'Siti Aminah', 'email' => 'siti@erusea.test']);

        $this->actingAs($this->admin, 'admin')
            ->patchJson("/api/admin/employees/{$employee->id_employee}", [
                'role' => 'Stock Keeper',
                'phone_num' => '+62 812-3456-789',
            ])
            ->assertOk()
            ->assertExactJson([
                'message' => 'Employee updated.',
                'data' => [
                    'id' => $employee->id_employee,
                    'name' => 'Siti Aminah',
                    'email' => 'siti@erusea.test',
                    'role' => 'Stock Keeper',
                    'phone_num' => '+62 812-3456-789',
                    'status' => 'Inactive',
                    'joined_at' => $employee->created_at->toJSON(),
                    'shifts' => [],
                    'permissions' => [],
                    'attendance' => [],
                ],
            ]);

        $employee->refresh();
        $this->assertSame(EmployeeRole::StockKeeper, $employee->role);
        $this->assertSame('+62 812-3456-789', $employee->phone_num);
    }

    public function test_the_role_and_phone_number_can_be_changed_separately(): void
    {
        $employee = $this->employee([], ['role' => EmployeeRole::Cashier, 'phone_num' => '+62 812-3456-789']);
        $this->actingAs($this->admin, 'admin');

        $this->patchJson("/api/admin/employees/{$employee->id_employee}", ['role' => 'Manager'])
            ->assertOk()
            ->assertJsonPath('data.role', 'Manager')
            ->assertJsonPath('data.phone_num', '+62 812-3456-789');

        $this->patchJson("/api/admin/employees/{$employee->id_employee}", ['phone_num' => '0812 3456 7890'])
            ->assertOk()
            ->assertJsonPath('data.role', 'Manager')
            ->assertJsonPath('data.phone_num', '0812 3456 7890');

        $this->patchJson("/api/admin/employees/{$employee->id_employee}", ['phone_num' => null])
            ->assertOk()
            ->assertJsonPath('data.role', 'Manager')
            ->assertJsonPath('data.phone_num', null);
    }

    /**
     * @param  array<string, mixed>  $body
     * @param  array<string, string>  $expectedErrors
     */
    #[DataProvider('invalidUpdates')]
    public function test_invalid_updates_are_rejected_and_change_nothing(array $body, array $expectedErrors): void
    {
        $employee = $this->employee([], ['role' => EmployeeRole::Cashier, 'phone_num' => '+62 812-3456-789']);

        $this->actingAs($this->admin, 'admin')
            ->patchJson("/api/admin/employees/{$employee->id_employee}", $body)
            ->assertUnprocessable()
            ->assertJsonPath('errors', array_map(fn (string $message): array => [$message], $expectedErrors));

        $employee->refresh();
        $this->assertSame(EmployeeRole::Cashier, $employee->role);
        $this->assertSame('+62 812-3456-789', $employee->phone_num);
    }

    /**
     * Each case lists the field that should fail, with its single message.
     *
     * @return array<string, array{array<string, mixed>, array<string, string>}>
     */
    public static function invalidUpdates(): array
    {
        $roleMessage = 'Role must be one of: Cashier, Stock Keeper, Manager';
        $phoneMessage = 'Phone number may only contain digits, spaces and dashes, with an optional + at the start';

        return [
            'an empty request' => [[], ['role' => 'Send a role, phone number, shifts or permissions']],
            'an unknown role' => [['role' => 'Owner'], ['role' => $roleMessage]],
            'a role in lowercase' => [['role' => 'cashier'], ['role' => $roleMessage]],
            'a role of null' => [['role' => null], ['role' => $roleMessage]],
            'a phone number with letters' => [['phone_num' => '0812-ABC-123'], ['phone_num' => $phoneMessage]],
            'a phone number with brackets' => [['phone_num' => '(0812) 3456 789'], ['phone_num' => $phoneMessage]],
            'a phone number with a plus in the middle' => [['phone_num' => '0812+3456789'], ['phone_num' => $phoneMessage]],
            'a phone number with two dashes in a row' => [['phone_num' => '0812--3456789'], ['phone_num' => $phoneMessage]],
            'a phone number over 20 characters' => [
                ['phone_num' => '+62 812-3456-7890-1234'],
                ['phone_num' => 'Phone number must not be longer than 20 characters'],
            ],
        ];
    }

    public function test_employees_of_other_stores_and_unknown_ids_return_404(): void
    {
        $otherStoresEmployee = Employee::factory()->create();

        $this->actingAs($this->admin, 'admin')
            ->patchJson("/api/admin/employees/{$otherStoresEmployee->id_employee}", ['role' => 'Manager'])
            ->assertNotFound()
            ->assertExactJson(['message' => 'No employee with this ID works in your store.']);

        $this->patchJson('/api/admin/employees/999', ['role' => 'Manager'])->assertNotFound();

        $this->assertNull($otherStoresEmployee->fresh()->role);
    }

    public function test_employee_endpoints_require_an_admin_with_a_store(): void
    {
        $employee = $this->employee();

        $this->getJson('/api/admin/employees')->assertUnauthorized();
        $this->patchJson("/api/admin/employees/{$employee->id_employee}", ['role' => 'Manager'])->assertUnauthorized();

        $this->actingAs($employee->user, 'web')
            ->getJson('/api/admin/employees')
            ->assertUnauthorized();

        $this->actingAs(Admin::factory()->create(), 'admin')
            ->getJson('/api/admin/employees')
            ->assertConflict();

        $this->assertNull($employee->fresh()->role);
    }

    public function test_after_approval_the_admin_sets_a_role_and_sees_the_employee_active_once_they_log_in(): void
    {
        $this->postJson('/api/user/register', [
            'name' => 'Siti Aminah',
            'email' => 'siti@erusea.test',
            'password' => 'secret123!',
            'password_confirmation' => 'secret123!',
            'store_code' => 'erusea-123',
        ])->assertCreated();
        $siti = User::where('email', 'siti@erusea.test')->sole();

        $employeeId = $this->actingAs($this->admin, 'admin')
            ->postJson("/api/admin/applicants/{$siti->id_user}/approve")
            ->assertOk()
            ->json('data.id');

        $this->patchJson("/api/admin/employees/{$employeeId}", ['role' => 'Cashier', 'phone_num' => '+62 812-3456-789'])
            ->assertOk();
        $this->getJson('/api/admin/employees')->assertJsonPath('data.0.status', 'Inactive');

        $this->postJson('/api/user/login', ['email' => 'siti@erusea.test', 'password' => 'secret123!'])
            ->assertOk()
            ->assertJsonPath('data.role', 'Cashier')
            ->assertJsonPath('data.phone_num', '+62 812-3456-789');

        $this->getJson('/api/admin/employees')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Siti Aminah')
            ->assertJsonPath('data.0.role', 'Cashier')
            ->assertJsonPath('data.0.status', 'Active');
    }
}

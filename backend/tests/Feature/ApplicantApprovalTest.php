<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Employee;
use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApplicantApprovalTest extends TestCase
{
    use RefreshDatabase;

    /**
     * The store whose applicants these tests review.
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
     * Create a pending applicant of the test store.
     *
     * @param  array<string, mixed>  $attributes
     */
    private function applicant(array $attributes = []): User
    {
        return User::factory()->create(array_merge(['id_store' => $this->store->id_store], $attributes));
    }

    /**
     * Register Siti through the API with the test store's code.
     */
    private function registerSiti(): User
    {
        $this->postJson('/api/user/register', [
            'name' => 'Siti Aminah',
            'email' => 'siti@erusea.test',
            'password' => 'secret123!',
            'password_confirmation' => 'secret123!',
            'store_code' => 'erusea-123',
        ])->assertCreated();

        return User::where('email', 'siti@erusea.test')->sole();
    }

    public function test_an_admin_sees_only_their_own_stores_pending_applicants_oldest_first(): void
    {
        $newer = $this->applicant(['name' => 'Rina Wati', 'email' => 'rina@erusea.test', 'created_at' => now()->subMinute()]);
        $older = $this->applicant(['name' => 'Siti Aminah', 'email' => 'siti@erusea.test', 'created_at' => now()->subMinutes(5)]);
        Employee::factory()->create([
            'id_user' => User::factory()->approved()->create(['id_store' => $this->store->id_store])->id_user,
        ]);
        User::factory()->create();

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/applicants')
            ->assertOk()
            ->assertExactJson([
                'message' => 'Applicants waiting for approval.',
                'data' => [
                    [
                        'id' => $older->id_user,
                        'name' => 'Siti Aminah',
                        'email' => 'siti@erusea.test',
                        'applied_at' => $older->created_at->toJSON(),
                    ],
                    [
                        'id' => $newer->id_user,
                        'name' => 'Rina Wati',
                        'email' => 'rina@erusea.test',
                        'applied_at' => $newer->created_at->toJSON(),
                    ],
                ],
            ]);
    }

    public function test_an_admin_without_a_store_is_told_to_create_it_first(): void
    {
        $applicant = $this->applicant();

        $this->actingAs(Admin::factory()->create(), 'admin')
            ->getJson('/api/admin/applicants')
            ->assertConflict()
            ->assertExactJson(['message' => 'You need to create your store first.']);

        $this->postJson("/api/admin/applicants/{$applicant->id_user}/approve")->assertConflict();
    }

    public function test_an_approved_applicant_becomes_an_employee_who_can_log_in(): void
    {
        $siti = $this->registerSiti();

        $response = $this->actingAs($this->admin, 'admin')
            ->postJson("/api/admin/applicants/{$siti->id_user}/approve");

        $employee = Employee::sole();

        $response->assertOk()->assertExactJson([
            'message' => 'Applicant approved. They can now log in.',
            'data' => [
                'id' => $employee->id_employee,
                'name' => 'Siti Aminah',
                'email' => 'siti@erusea.test',
                'role' => null,
                'phone_num' => null,
                'status' => 'Inactive',
                'joined_at' => $employee->created_at->toJSON(),
                'shifts' => [],
                'permissions' => [],
                'attendance' => [],
            ],
        ]);
        $this->assertTrue($siti->fresh()->isApproved());
        $this->assertTrue($employee->user->is($siti));
        $this->getJson('/api/admin/applicants')->assertOk()->assertJsonPath('data', []);

        $this->postJson('/api/user/login', ['email' => 'siti@erusea.test', 'password' => 'secret123!'])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.role', null);

        $this->assertAuthenticatedAs($siti, 'web');
    }

    public function test_approving_the_same_applicant_twice_returns_404_the_second_time(): void
    {
        $applicant = $this->applicant();

        $this->actingAs($this->admin, 'admin')
            ->postJson("/api/admin/applicants/{$applicant->id_user}/approve")
            ->assertOk();

        $this->postJson("/api/admin/applicants/{$applicant->id_user}/approve")->assertNotFound();

        $this->assertSame(1, Employee::count());
    }

    public function test_applicants_of_other_stores_and_unknown_ids_return_404(): void
    {
        $otherStoresApplicant = User::factory()->create();

        $this->actingAs($this->admin, 'admin')
            ->postJson("/api/admin/applicants/{$otherStoresApplicant->id_user}/approve")
            ->assertNotFound()
            ->assertExactJson(['message' => 'No applicant with this ID is waiting for approval in your store.']);

        $this->postJson("/api/admin/applicants/{$otherStoresApplicant->id_user}/decline")->assertNotFound();
        $this->postJson('/api/admin/applicants/999/approve')->assertNotFound();

        $this->assertModelExists($otherStoresApplicant);
        $this->assertFalse($otherStoresApplicant->fresh()->isApproved());
        $this->assertSame(0, Employee::count());
    }

    public function test_declining_deletes_the_registration_so_the_email_can_register_again(): void
    {
        $siti = $this->registerSiti();

        $this->actingAs($this->admin, 'admin')
            ->postJson("/api/admin/applicants/{$siti->id_user}/decline")
            ->assertOk()
            ->assertExactJson(['message' => 'Applicant declined. Their registration was deleted.', 'data' => null]);

        $this->assertModelMissing($siti);
        $this->registerSiti();
    }

    public function test_an_approved_employee_cannot_be_declined(): void
    {
        $employee = Employee::factory()->create([
            'id_user' => User::factory()->approved()->create(['id_store' => $this->store->id_store])->id_user,
        ]);

        $this->actingAs($this->admin, 'admin')
            ->postJson("/api/admin/applicants/{$employee->id_user}/decline")
            ->assertNotFound();

        $this->assertModelExists($employee);
        $this->assertModelExists($employee->user);
    }

    public function test_applicant_endpoints_require_an_admin_login(): void
    {
        $applicant = $this->applicant();

        $this->getJson('/api/admin/applicants')->assertUnauthorized();
        $this->postJson("/api/admin/applicants/{$applicant->id_user}/approve")->assertUnauthorized();

        $this->actingAs(User::factory()->approved()->create(['id_store' => $this->store->id_store]), 'web')
            ->getJson('/api/admin/applicants')
            ->assertUnauthorized();

        $this->assertFalse($applicant->fresh()->isApproved());
    }
}

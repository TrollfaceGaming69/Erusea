<?php

namespace Tests\Feature;

use App\Enums\AttendanceStatus;
use App\Enums\Permission;
use App\Enums\Weekday;
use App\Models\Admin;
use App\Models\Attendance;
use App\Models\Employee;
use App\Models\EmployeePermission;
use App\Models\EmployeeShift;
use App\Models\Store;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class EmployeeScheduleTest extends TestCase
{
    use RefreshDatabase;

    /**
     * The store's local time zone, as set in config/app.php.
     */
    private const TIMEZONE = 'Asia/Jakarta';

    private Store $store;

    private Admin $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->store = Store::factory()->create();
        $this->admin = $this->store->admin;
    }

    /**
     * Freeze the clock at a local date and time, e.g. "2026-12-07 08:05".
     * 7 December 2026 is a Monday.
     */
    private function travelToLocal(string $localDateTime): void
    {
        $this->travelTo(CarbonImmutable::parse($localDateTime, self::TIMEZONE));
    }

    /**
     * Create an approved employee of the test store who logs in with
     * siti@erusea.test and "secret123!".
     */
    private function employee(): Employee
    {
        $user = User::factory()->approved()->create([
            'id_store' => $this->store->id_store,
            'email' => 'siti@erusea.test',
            'password' => 'secret123!',
        ]);

        return Employee::factory()->create(['id_user' => $user->id_user]);
    }

    /**
     * Schedule the employee on a weekday from 08:00 to 16:00.
     */
    private function scheduleShift(Employee $employee, Weekday $day, string $createdAt = '2026-11-01 09:00'): EmployeeShift
    {
        return EmployeeShift::factory()->create([
            'id_employee' => $employee->id_employee,
            'day' => $day,
            'start_time' => '08:00',
            'end_time' => '16:00',
            'created_at' => CarbonImmutable::parse($createdAt, self::TIMEZONE),
        ]);
    }

    private function logInAsSiti(): void
    {
        $this->postJson('/api/user/login', ['email' => 'siti@erusea.test', 'password' => 'secret123!'])->assertOk();
    }

    /**
     * @param  array<string, mixed>  $changes
     */
    private function saveEmployee(Employee $employee, array $changes): TestResponse
    {
        return $this->actingAs($this->admin, 'admin')
            ->patchJson("/api/admin/employees/{$employee->id_employee}", $changes);
    }

    public function test_an_admin_can_save_an_employees_shifts_and_permissions(): void
    {
        $employee = $this->employee();

        $this->saveEmployee($employee, [
            'shifts' => [
                ['day' => 'Wednesday', 'start_time' => '13:00', 'end_time' => '21:00'],
                ['day' => 'Monday', 'start_time' => '08:00', 'end_time' => '16:00'],
            ],
            'permissions' => ['View Finance', 'Manage Transaction'],
        ])
            ->assertOk()
            ->assertJsonPath('data.shifts', [
                ['day' => 'Monday', 'start_time' => '08:00', 'end_time' => '16:00'],
                ['day' => 'Wednesday', 'start_time' => '13:00', 'end_time' => '21:00'],
            ])
            ->assertJsonPath('data.permissions', ['Manage Transaction', 'View Finance']);

        $this->assertSame(2, $employee->shifts()->count());
        $this->assertSame(2, $employee->permissions()->count());

        $this->getJson('/api/admin/employees')
            ->assertOk()
            ->assertJsonPath('data.0.shifts.1.day', 'Wednesday')
            ->assertJsonPath('data.0.permissions', ['Manage Transaction', 'View Finance']);
    }

    public function test_a_new_employee_starts_with_every_day_off_and_no_permissions(): void
    {
        $this->employee();

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/employees')
            ->assertOk()
            ->assertJsonPath('data.0.shifts', [])
            ->assertJsonPath('data.0.permissions', [])
            ->assertJsonPath('data.0.attendance', []);
    }

    public function test_saving_replaces_the_schedule_and_keeps_days_that_stay_scheduled(): void
    {
        $employee = $this->employee();
        $monday = $this->scheduleShift($employee, Weekday::Monday);
        $this->scheduleShift($employee, Weekday::Tuesday);
        EmployeePermission::factory()->create(['id_employee' => $employee->id_employee, 'permission' => Permission::ViewFinance]);

        $this->saveEmployee($employee, [
            'shifts' => [
                ['day' => 'Monday', 'start_time' => '09:00', 'end_time' => '17:00'],
                ['day' => 'Friday', 'start_time' => '10:00', 'end_time' => '14:00'],
            ],
            'permissions' => ['Manage Inventory'],
        ])->assertOk();

        $this->assertEqualsCanonicalizing(['Monday', 'Friday'], $employee->shifts()->pluck('day')->map->value->all());
        $updatedMonday = $employee->shifts()->where('day', 'Monday')->sole();
        $this->assertTrue($updatedMonday->is($monday));
        $this->assertSame('09:00', $updatedMonday->startTime());
        $this->assertTrue($updatedMonday->created_at->equalTo($monday->created_at));
        $this->assertSame(['Manage Inventory'], $employee->fresh()->orderedPermissions());
    }

    public function test_empty_lists_set_every_day_off_and_remove_every_permission(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday);
        EmployeePermission::factory()->create(['id_employee' => $employee->id_employee]);

        $this->saveEmployee($employee, ['shifts' => [], 'permissions' => []])
            ->assertOk()
            ->assertJsonPath('data.shifts', [])
            ->assertJsonPath('data.permissions', []);

        $this->assertSame(0, $employee->shifts()->count());
        $this->assertSame(0, $employee->permissions()->count());
    }

    public function test_changing_only_the_role_leaves_the_shifts_and_permissions_alone(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday);
        EmployeePermission::factory()->create(['id_employee' => $employee->id_employee]);

        $this->saveEmployee($employee, ['role' => 'Manager'])
            ->assertOk()
            ->assertJsonPath('data.role', 'Manager')
            ->assertJsonPath('data.shifts.0.day', 'Monday')
            ->assertJsonPath('data.permissions', ['Manage Transaction']);
    }

    /**
     * @param  array<string, mixed>  $body
     * @param  array<string, string>  $expectedErrors
     */
    #[DataProvider('invalidSchedules')]
    public function test_invalid_shifts_and_permissions_are_rejected_and_change_nothing(array $body, array $expectedErrors): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday);

        $this->saveEmployee($employee, $body)
            ->assertUnprocessable()
            ->assertJsonPath('errors', array_map(fn (string $message): array => [$message], $expectedErrors));

        $this->assertSame(['Monday'], $employee->shifts()->pluck('day')->map->value->all());
        $this->assertSame(0, $employee->permissions()->count());
    }

    /**
     * @return array<string, array{array<string, mixed>, array<string, string>}>
     */
    public static function invalidSchedules(): array
    {
        $shift = fn (string $day, string $start = '08:00', string $end = '16:00'): array => [
            'day' => $day,
            'start_time' => $start,
            'end_time' => $end,
        ];
        $timeMessage = 'Enter both times as HH:MM (24-hour)';

        return [
            'shifts that are not a list' => [['shifts' => 'Monday'], ['shifts' => 'Shifts must be a list of working days']],
            'an unknown day' => [
                ['shifts' => [$shift('Funday')]],
                ['shifts.0.day' => 'Day must be one of: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday'],
            ],
            'the same day twice' => [
                ['shifts' => [$shift('Monday'), $shift('Monday', '13:00', '18:00')]],
                ['shifts.0.day' => 'Each day can only have one shift', 'shifts.1.day' => 'Each day can only have one shift'],
            ],
            'a time without a leading zero' => [['shifts' => [$shift('Monday', '8:00')]], ['shifts.0.start_time' => $timeMessage]],
            'an hour past 23' => [['shifts' => [$shift('Monday', '08:00', '24:00')]], ['shifts.0.end_time' => $timeMessage]],
            'a missing end time' => [
                ['shifts' => [['day' => 'Monday', 'start_time' => '08:00']]],
                ['shifts.0.end_time' => $timeMessage],
            ],
            'an end time before the start time' => [
                ['shifts' => [$shift('Monday', '16:00', '08:00')]],
                ['shifts.0.end_time' => 'End time must be after start time'],
            ],
            'an end time equal to the start time' => [
                ['shifts' => [$shift('Tuesday', '08:00', '08:00')]],
                ['shifts.0.end_time' => 'End time must be after start time'],
            ],
            'an unknown permission' => [
                ['permissions' => ['Delete Store']],
                ['permissions.0' => 'Permission must be one of: Manage Transaction, Manage Inventory, View Finance, Manage Employees'],
            ],
            'the same permission twice' => [
                ['permissions' => ['View Finance', 'View Finance']],
                ['permissions.0' => 'Each permission can only be granted once', 'permissions.1' => 'Each permission can only be granted once'],
            ],
        ];
    }

    public function test_logging_in_before_the_shift_starts_records_the_employee_as_present(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday);
        $this->travelToLocal('2026-12-07 07:55');

        $this->logInAsSiti();

        $attendance = $employee->attendances()->sole();
        $this->assertSame('2026-12-07', $attendance->dateString());
        $this->assertSame('07:55', $attendance->checkInTime());
        $this->assertNull($attendance->checkOutTime());
        $this->assertSame(AttendanceStatus::Present, $attendance->status);
    }

    public function test_logging_in_after_the_shift_starts_records_the_employee_as_late(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday);
        $this->travelToLocal('2026-12-07 08:05');

        $this->logInAsSiti();

        $this->assertSame(AttendanceStatus::Late, $employee->attendances()->sole()->status);
    }

    public function test_working_on_a_day_off_counts_as_present(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday);
        $this->travelToLocal('2026-12-08 10:00');

        $this->logInAsSiti();

        $this->assertSame(AttendanceStatus::Present, $employee->attendances()->sole()->status);
    }

    public function test_the_check_in_uses_the_stores_local_date_and_time(): void
    {
        $employee = $this->employee();
        $this->travelTo(CarbonImmutable::parse('2026-12-06 23:30', 'UTC'));

        $this->logInAsSiti();

        $attendance = $employee->attendances()->sole();
        $this->assertSame('2026-12-07', $attendance->dateString());
        $this->assertSame('06:30', $attendance->checkInTime());
    }

    public function test_only_the_first_request_of_the_day_is_the_check_in(): void
    {
        $employee = $this->employee();
        $this->travelToLocal('2026-12-07 07:50');
        $this->logInAsSiti();

        $this->travelToLocal('2026-12-07 09:30');
        $this->getJson('/api/user/me')->assertOk();

        $this->assertSame('07:50', $employee->attendances()->sole()->checkInTime());
    }

    public function test_a_remembered_session_is_checked_in_on_its_first_request_of_a_new_day(): void
    {
        $employee = $this->employee();
        $this->travelToLocal('2026-12-07 07:50');
        $this->logInAsSiti();

        $this->travelToLocal('2026-12-08 08:10');
        $this->getJson('/api/user/me')->assertOk();

        $this->assertSame(['2026-12-07', '2026-12-08'], $employee->attendances()->orderBy('date')->get()->map->dateString()->all());
    }

    public function test_logging_out_records_the_check_out_time(): void
    {
        $employee = $this->employee();
        $this->travelToLocal('2026-12-07 07:50');
        $this->logInAsSiti();

        $this->travelToLocal('2026-12-07 16:05');
        $this->postJson('/api/user/logout')->assertOk();

        $this->assertSame('16:05', $employee->attendances()->sole()->checkOutTime());
    }

    public function test_two_first_requests_at_the_same_moment_keep_one_check_in(): void
    {
        $employee = $this->employee();
        $this->travelToLocal('2026-12-07 07:50');

        Attendance::creating(function () use ($employee): void {
            DB::table('attendances')->insert([
                'id_employee' => $employee->id_employee,
                'date' => '2026-12-07',
                'check_in' => '07:50',
                'status' => 'present',
            ]);
        });

        $this->logInAsSiti();

        $this->assertSame(1, $employee->attendances()->count());
    }

    public function test_the_admin_sees_attendance_with_missed_scheduled_days_marked_absent(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday, '2026-12-01 10:00');
        Attendance::factory()->create([
            'id_employee' => $employee->id_employee,
            'date' => '2026-12-07',
            'check_in' => '07:58',
            'check_out' => '16:02',
        ]);
        Attendance::factory()->create([
            'id_employee' => $employee->id_employee,
            'date' => '2026-12-15',
            'check_in' => '08:30',
            'check_out' => null,
        ]);
        $this->travelToLocal('2026-12-15 09:00');

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/employees')
            ->assertOk()
            ->assertJsonPath('data.0.attendance', [
                ['date' => '2026-12-15', 'check_in' => '08:30', 'check_out' => null, 'status' => 'present'],
                ['date' => '2026-12-14', 'check_in' => null, 'check_out' => null, 'status' => 'absent'],
                ['date' => '2026-12-07', 'check_in' => '07:58', 'check_out' => '16:02', 'status' => 'present'],
            ]);
    }

    public function test_today_is_not_absent_before_the_employee_checks_in(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday, '2026-12-01 10:00');
        $this->travelToLocal('2026-12-07 15:00');

        $this->actingAs($this->admin, 'admin')
            ->getJson('/api/admin/employees')
            ->assertOk()
            ->assertJsonPath('data.0.attendance', []);
    }

    public function test_the_attendance_history_covers_the_last_30_days(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday, '2026-10-01 10:00');
        Attendance::factory()->create(['id_employee' => $employee->id_employee, 'date' => '2026-11-02']);
        $this->travelToLocal('2026-12-15 09:00');

        $response = $this->actingAs($this->admin, 'admin')->getJson('/api/admin/employees')->assertOk();

        $this->assertSame(
            ['2026-12-14', '2026-12-07', '2026-11-30', '2026-11-23', '2026-11-16'],
            array_column($response->json('data.0.attendance'), 'date'),
        );
        $this->assertSame(['absent'], array_values(array_unique(array_column($response->json('data.0.attendance'), 'status'))));
    }

    public function test_deleting_an_employee_removes_their_shifts_permissions_and_attendance(): void
    {
        $employee = $this->employee();
        $this->scheduleShift($employee, Weekday::Monday);
        EmployeePermission::factory()->create(['id_employee' => $employee->id_employee]);
        Attendance::factory()->create(['id_employee' => $employee->id_employee]);

        $employee->delete();

        $this->assertSame(0, EmployeeShift::count());
        $this->assertSame(0, EmployeePermission::count());
        $this->assertSame(0, Attendance::count());
    }
}

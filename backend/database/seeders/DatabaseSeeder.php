<?php

namespace Database\Seeders;

use App\Enums\Currency;
use App\Enums\EmployeeRole;
use App\Enums\Permission;
use App\Enums\StoreCategory;
use App\Enums\Weekday;
use App\Models\Admin;
use App\Models\Attendance;
use App\Models\Employee;
use App\Models\EmployeePermission;
use App\Models\EmployeeShift;
use App\Models\Store;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed a demo admin with a store, one approved employee and one pending
     * applicant. The employee works Monday to Friday 08:00–16:00, can manage
     * transactions, and has two days of attendance. Every demo account uses
     * the password "secret123!".
     */
    public function run(): void
    {
        $admin = Admin::factory()->create([
            'name' => 'Demo Admin',
            'email' => 'demo-admin@erusea.test',
            'password' => 'secret123!',
        ]);

        $store = Store::factory()->create([
            'id_admin' => $admin->id_admin,
            'store_name' => 'Demo Store',
            'store_code' => 'demo-1234',
            'currency' => Currency::Idr,
            'store_category' => StoreCategory::Grocery,
        ]);

        $employeeUser = User::factory()->approved()->create([
            'id_store' => $store->id_store,
            'name' => 'Demo Employee',
            'email' => 'demo-employee@erusea.test',
            'password' => 'secret123!',
        ]);

        $employee = Employee::factory()->withRole(EmployeeRole::Cashier)->create([
            'id_user' => $employeeUser->id_user,
            'phone_num' => '+62 812-0000-0000',
        ]);

        foreach ([Weekday::Monday, Weekday::Tuesday, Weekday::Wednesday, Weekday::Thursday, Weekday::Friday] as $day) {
            EmployeeShift::factory()->create([
                'id_employee' => $employee->id_employee,
                'day' => $day,
                'start_time' => '08:00',
                'end_time' => '16:00',
            ]);
        }

        EmployeePermission::factory()->create([
            'id_employee' => $employee->id_employee,
            'permission' => Permission::ManageTransaction,
        ]);

        $today = Employee::localNow();
        Attendance::factory()->create([
            'id_employee' => $employee->id_employee,
            'date' => $today->subDays(1)->format('Y-m-d'),
            'check_in' => '07:58',
            'check_out' => '16:02',
        ]);
        Attendance::factory()->late('08:20')->create([
            'id_employee' => $employee->id_employee,
            'date' => $today->subDays(2)->format('Y-m-d'),
            'check_out' => '16:00',
        ]);

        User::factory()->create([
            'id_store' => $store->id_store,
            'name' => 'Demo Applicant',
            'email' => 'demo-applicant@erusea.test',
            'password' => 'secret123!',
        ]);
    }
}

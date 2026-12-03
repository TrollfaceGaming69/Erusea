<?php

namespace Database\Seeders;

use App\Enums\Currency;
use App\Enums\EmployeeRole;
use App\Enums\StoreCategory;
use App\Models\Admin;
use App\Models\Employee;
use App\Models\Store;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed a demo admin with a store, one approved employee and one pending
     * applicant. Every demo account uses the password "secret123!".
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

        Employee::factory()->withRole(EmployeeRole::Cashier)->create([
            'id_user' => $employeeUser->id_user,
            'phone_num' => '+62 812-0000-0000',
        ]);

        User::factory()->create([
            'id_store' => $store->id_store,
            'name' => 'Demo Applicant',
            'email' => 'demo-applicant@erusea.test',
            'password' => 'secret123!',
        ]);
    }
}

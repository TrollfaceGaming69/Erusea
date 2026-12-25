<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\Store;
use App\Models\User;
use Illuminate\Http\Request;

abstract class Controller
{
    /**
     * Get the logged-in admin's store. Only call this behind the admin.store
     * middleware, which has already checked that the store exists.
     */
    protected function adminStore(Request $request): Store
    {
        /** @var Admin $admin */
        $admin = $request->user('admin');

        /** @var Store */
        return $admin->store;
    }

    /**
     * Get the store of whoever is logged in: the admin's own store, or the
     * store an employee works at. Only call this behind admin.store or
     * auth.user, which make $request->user() the admin or the employee.
     */
    protected function currentStore(Request $request): Store
    {
        /** @var Admin|User $account */
        $account = $request->user();

        /** @var Store */
        return $account->store;
    }
}

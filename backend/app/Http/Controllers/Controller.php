<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\Store;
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
}

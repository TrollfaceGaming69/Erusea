<?php

namespace App\Http\Requests\Concerns;

use App\Models\Admin;
use App\Models\Store;
use App\Models\User;

/**
 * Gives inventory form requests the store of the logged-in admin or
 * employee. The routes' auth middleware makes $this->user() that account.
 */
trait UsesCurrentStore
{
    /**
     * The store of the logged-in admin or employee.
     */
    protected function store(): Store
    {
        /** @var Admin|User $account */
        $account = $this->user();

        /** @var Store */
        return $account->store;
    }

    /**
     * Whether this request creates a record rather than editing one.
     */
    protected function isCreating(): bool
    {
        return $this->route('id') === null;
    }
}

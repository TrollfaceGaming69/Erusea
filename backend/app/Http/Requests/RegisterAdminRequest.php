<?php

namespace App\Http\Requests;

use App\Models\Admin;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Unique;

/**
 * Validate a new store owner's name, email and password.
 */
class RegisterAdminRequest extends RegisterAccountRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Admin emails only have to be unique among admins, so the same person can
     * also hold an employee account with that email.
     */
    protected function emailUniqueRule(): Unique
    {
        return Rule::unique(Admin::class, 'email');
    }
}

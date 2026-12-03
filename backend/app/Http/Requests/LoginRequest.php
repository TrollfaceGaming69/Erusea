<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

/**
 * Validate the email and password sent to an admin or employee login
 * endpoint, plus the login form's "Remember me" checkbox.
 */
class LoginRequest extends FormRequest
{
    /**
     * The message for a wrong password or an unknown email. Both get the same
     * message, so the login form doesn't reveal which emails have accounts.
     */
    public const INVALID_CREDENTIALS_MESSAGE = 'The email or password is incorrect';

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'email' => ['bail', 'required', 'string', 'email'],
            'password' => ['bail', 'required', 'string'],
            'remember' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * Get the error messages for the defined validation rules.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.required' => 'Email is required',
            'email.string' => 'Please enter a valid email address',
            'email.email' => 'Please enter a valid email address',
            'password.required' => 'Password is required',
            'remember.boolean' => 'Remember me must be true or false',
        ];
    }

    /**
     * Compare emails in lowercase, the way registration stores them.
     */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => Str::lower(trim($this->input('email')))]);
        }
    }

    /**
     * Get the credentials to check against the account's table.
     *
     * @return array{email: string, password: string}
     */
    public function credentials(): array
    {
        return $this->safe()->only(['email', 'password']);
    }

    /**
     * Determine whether the login should survive closing the browser.
     */
    public function shouldRemember(): bool
    {
        return $this->boolean('remember');
    }
}

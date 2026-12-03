<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Unique;

/**
 * Shared name, email and password rules for admin and employee registration.
 *
 * The rules and messages repeat the ones in frontend/src/pages/Login.tsx, so
 * both sides tell the user the same thing. Each field stops at its first
 * failed rule and reports one message, as the form does. Subclasses add
 * the email uniqueness rule for their own table.
 */
abstract class RegisterAccountRequest extends FormRequest
{
    /**
     * The message for an email that another account of the same kind uses.
     */
    public const EMAIL_TAKEN_MESSAGE = 'This email is already registered';

    /**
     * The message the frontend shows for any broken password rule.
     */
    protected const PASSWORD_MESSAGE = 'Password must be 8 characters long and must contain a number and a special character';

    /**
     * The longest password bcrypt can hash; it ignores anything after this.
     */
    protected const MAX_PASSWORD_LENGTH = 72;

    /**
     * The special characters the frontend password rule accepts.
     */
    protected const SPECIAL_CHARACTERS = '!@#$%^&*()_+-=[]{};\':"\\|,.<>/?';

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, list<string|Unique>>
     */
    public function rules(): array
    {
        return [
            'name' => ['bail', 'required', 'string', 'max:255', 'regex:/^[a-zA-Z\s]+$/'],
            'email' => [
                'bail',
                'required',
                'string',
                'max:255',
                'email',
                'regex:/^[^\s@]+@[^\s@]+\.[^\s@]+$/',
                $this->emailUniqueRule(),
            ],
            'password' => [
                'bail',
                'required',
                'string',
                'min:8',
                'max:'.static::MAX_PASSWORD_LENGTH,
                'regex:/\d/',
                'regex:/['.preg_quote(static::SPECIAL_CHARACTERS, '/').']/',
            ],
            'password_confirmation' => ['bail', 'required', 'same:password'],
        ];
    }

    /**
     * Get the rule that keeps emails unique within the account's own table.
     */
    abstract protected function emailUniqueRule(): Unique;

    /**
     * Get the error messages for the defined validation rules.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Name is required',
            'name.string' => 'Name must consist of characters only',
            'name.max' => 'Name must not be longer than 255 characters',
            'name.regex' => 'Name must consist of characters only',
            'email.required' => 'Email is required',
            'email.string' => 'Please enter a valid email address',
            'email.max' => 'Email must not be longer than 255 characters',
            'email.email' => 'Please enter a valid email address',
            'email.regex' => 'Please enter a valid email address',
            'email.unique' => static::EMAIL_TAKEN_MESSAGE,
            'password.required' => 'Password is required',
            'password.string' => static::PASSWORD_MESSAGE,
            'password.min' => static::PASSWORD_MESSAGE,
            'password.max' => 'Password must not be longer than '.static::MAX_PASSWORD_LENGTH.' characters',
            'password.regex' => static::PASSWORD_MESSAGE,
            'password_confirmation.required' => 'Please confirm your password',
            'password_confirmation.same' => 'Passwords do not match',
        ];
    }

    /**
     * Store emails in lowercase, so "Budi@Erusea.test" and "budi@erusea.test"
     * count as the same address on every database.
     */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => Str::lower(trim($this->input('email')))]);
        }
    }

    /**
     * Get the validated account attributes. The model hashes the password.
     *
     * @return array{name: string, email: string, password: string}
     */
    public function accountAttributes(): array
    {
        return $this->safe()->only(['name', 'email', 'password']);
    }
}

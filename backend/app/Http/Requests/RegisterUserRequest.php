<?php

namespace App\Http\Requests;

use App\Models\Store;
use App\Models\User;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;
use Illuminate\Validation\Rules\Unique;

/**
 * Validate an employee's registration: the shared name, email and password
 * rules, plus the code of the store they want to join. The store code
 * messages repeat the ones on the registration form's store code step.
 */
class RegisterUserRequest extends RegisterAccountRequest
{
    /**
     * The message for a code that no store uses.
     */
    public const UNKNOWN_STORE_CODE_MESSAGE = 'No store uses this code';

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
     * @return array<string, list<string|Unique|Exists>>
     */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'store_code' => ['bail', 'required', 'string', Rule::exists(Store::class, 'store_code')],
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
            ...parent::messages(),
            'store_code.required' => 'Verification code is required',
            'store_code.string' => self::UNKNOWN_STORE_CODE_MESSAGE,
            'store_code.exists' => self::UNKNOWN_STORE_CODE_MESSAGE,
        ];
    }

    /**
     * Employee emails only have to be unique among employees, so the same
     * person can also hold an admin account with that email.
     */
    protected function emailUniqueRule(): Unique
    {
        return Rule::unique(User::class, 'email');
    }

    /**
     * Get the store whose code the employee entered.
     */
    public function storeToJoin(): Store
    {
        return Store::where('store_code', $this->validated('store_code'))->firstOrFail();
    }
}

<?php

namespace App\Http\Requests;

use App\Enums\EmployeeRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;
use Illuminate\Validation\Rules\RequiredIf;

/**
 * Validate an admin's change to an employee's role, phone number or both.
 * A field that isn't sent stays as it is. Sending a null phone number clears
 * it; the role can be changed but not cleared. Each field reports only its
 * first failed rule.
 */
class UpdateEmployeeRequest extends FormRequest
{
    /**
     * The longest phone number the employees table can store.
     */
    public const PHONE_MAX_LENGTH = 20;

    /**
     * The message for a phone number in the wrong format.
     */
    public const PHONE_MESSAGE = 'Phone number may only contain digits, spaces and dashes, with an optional + at the start';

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
     * The role check comes first, so a role that is sent is always checked
     * against the three roles. The required rule only applies when the
     * request has neither field.
     *
     * @return array<string, list<string|Enum|RequiredIf>>
     */
    public function rules(): array
    {
        return [
            'role' => [
                'bail',
                Rule::enum(EmployeeRole::class),
                Rule::requiredIf(fn (): bool => ! $this->has('phone_num')),
            ],
            'phone_num' => [
                'bail',
                'nullable',
                'string',
                'max:'.self::PHONE_MAX_LENGTH,
                'regex:/^\+?[0-9]+([ -][0-9]+)*$/',
            ],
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
            'role.required' => 'Send a role, a phone number or both',
            'role.enum' => 'Role must be one of: '.implode(', ', array_column(EmployeeRole::cases(), 'value')),
            'phone_num.string' => self::PHONE_MESSAGE,
            'phone_num.max' => 'Phone number must not be longer than '.self::PHONE_MAX_LENGTH.' characters',
            'phone_num.regex' => self::PHONE_MESSAGE,
        ];
    }
}

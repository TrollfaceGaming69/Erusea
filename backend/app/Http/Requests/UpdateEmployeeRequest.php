<?php

namespace App\Http\Requests;

use App\Enums\EmployeeRole;
use App\Enums\Permission;
use App\Enums\Weekday;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;
use Illuminate\Validation\Rules\RequiredIf;
use Illuminate\Validation\Validator;

/**
 * Validate an admin's change to an employee's role, phone number, weekly
 * shifts or permissions. A field that isn't sent stays as it is.
 *
 * - Sending a null phone number clears it. The role can be changed but not
 *   cleared.
 * - "shifts" lists the days the employee works; every day not in the list
 *   becomes a day off, so [] means every day off.
 * - "permissions" lists every permission the employee has; [] removes all.
 *
 * Each field reports only its first failed rule, with the same messages as
 * the Manage Employee overlay.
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
     * The message for a shift time that isn't "HH:MM" on a 24-hour clock.
     */
    public const SHIFT_TIME_MESSAGE = 'Enter both times as HH:MM (24-hour)';

    /**
     * The message for a shift that ends at or before it starts.
     */
    public const SHIFT_ORDER_MESSAGE = 'End time must be after start time';

    /**
     * The fields an admin can change. At least one has to be sent.
     */
    private const CHANGEABLE_FIELDS = ['role', 'phone_num', 'shifts', 'permissions'];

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
     * request has none of the changeable fields.
     *
     * @return array<string, list<string|Enum|RequiredIf>>
     */
    public function rules(): array
    {
        return [
            'role' => [
                'bail',
                Rule::enum(EmployeeRole::class),
                Rule::requiredIf(fn (): bool => ! $this->hasAny(self::CHANGEABLE_FIELDS)),
            ],
            'phone_num' => [
                'bail',
                'nullable',
                'string',
                'max:'.self::PHONE_MAX_LENGTH,
                'regex:/^\+?[0-9]+([ -][0-9]+)*$/',
            ],
            'shifts' => ['bail', 'sometimes', 'array', 'list'],
            'shifts.*' => ['bail', 'array'],
            'shifts.*.day' => ['bail', 'required', 'string', Rule::enum(Weekday::class), 'distinct'],
            'shifts.*.start_time' => ['bail', 'required', 'string', 'date_format:H:i'],
            'shifts.*.end_time' => ['bail', 'required', 'string', 'date_format:H:i'],
            'permissions' => ['bail', 'sometimes', 'array', 'list'],
            'permissions.*' => ['bail', 'string', Rule::enum(Permission::class), 'distinct'],
        ];
    }

    /**
     * Check that each shift ends after it starts, once both times are valid.
     *
     * @return list<Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $shifts = $this->input('shifts');

                if (! is_array($shifts)) {
                    return;
                }

                foreach ($shifts as $index => $shift) {
                    $hasTimeErrors = $validator->errors()->hasAny([
                        "shifts.{$index}.start_time",
                        "shifts.{$index}.end_time",
                    ]);

                    if (! $hasTimeErrors && is_array($shift) && $shift['end_time'] <= $shift['start_time']) {
                        $validator->errors()->add("shifts.{$index}.end_time", self::SHIFT_ORDER_MESSAGE);
                    }
                }
            },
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
            'role.required' => 'Send a role, phone number, shifts or permissions',
            'role.enum' => 'Role must be one of: '.implode(', ', array_column(EmployeeRole::cases(), 'value')),
            'phone_num.string' => self::PHONE_MESSAGE,
            'phone_num.max' => 'Phone number must not be longer than '.self::PHONE_MAX_LENGTH.' characters',
            'phone_num.regex' => self::PHONE_MESSAGE,
            'shifts.array' => 'Shifts must be a list of working days',
            'shifts.list' => 'Shifts must be a list of working days',
            'shifts.*.array' => 'Each shift needs a day, a start time and an end time',
            'shifts.*.day.required' => 'Each shift needs a day',
            'shifts.*.day.string' => 'Day must be one of: '.implode(', ', array_column(Weekday::cases(), 'value')),
            'shifts.*.day.enum' => 'Day must be one of: '.implode(', ', array_column(Weekday::cases(), 'value')),
            'shifts.*.day.distinct' => 'Each day can only have one shift',
            'shifts.*.start_time.required' => self::SHIFT_TIME_MESSAGE,
            'shifts.*.start_time.string' => self::SHIFT_TIME_MESSAGE,
            'shifts.*.start_time.date_format' => self::SHIFT_TIME_MESSAGE,
            'shifts.*.end_time.required' => self::SHIFT_TIME_MESSAGE,
            'shifts.*.end_time.string' => self::SHIFT_TIME_MESSAGE,
            'shifts.*.end_time.date_format' => self::SHIFT_TIME_MESSAGE,
            'permissions.array' => 'Permissions must be a list',
            'permissions.list' => 'Permissions must be a list',
            'permissions.*.string' => 'Permission must be one of: '.implode(', ', array_column(Permission::cases(), 'value')),
            'permissions.*.enum' => 'Permission must be one of: '.implode(', ', array_column(Permission::cases(), 'value')),
            'permissions.*.distinct' => 'Each permission can only be granted once',
        ];
    }
}

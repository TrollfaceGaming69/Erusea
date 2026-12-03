<?php

namespace App\Http\Requests;

use App\Enums\Currency;
use App\Enums\StoreCategory;
use App\Models\Admin;
use App\Models\Store;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;
use Illuminate\Validation\Rules\Unique;
use Symfony\Component\HttpFoundation\Response;

/**
 * Validate a new store against the rules in frontend/src/pages/StoreCreation.tsx,
 * with the same messages. Each field reports only its first failed rule.
 *
 * The global TrimStrings middleware trims the input first, so spaces around
 * the name or code are not saved and don't count toward the code's length.
 */
class CreateStoreRequest extends FormRequest
{
    /**
     * The shortest store code the frontend accepts.
     */
    public const STORE_CODE_MIN_LENGTH = 8;

    /**
     * The message the frontend shows for any broken store code rule.
     */
    public const STORE_CODE_MESSAGE = 'Store code must be at least '.self::STORE_CODE_MIN_LENGTH.' characters and contain a letter, a number and a special character';

    /**
     * The message for a store code that another store already uses.
     */
    public const STORE_CODE_TAKEN_MESSAGE = 'This store code is already taken';

    /**
     * The message for an admin who already has their one store.
     */
    public const STORE_EXISTS_MESSAGE = 'You have already created your store.';

    /**
     * Allow the request only while the admin has no store. This runs before
     * validation, so a resubmitted form gets 409 instead of "code taken".
     */
    public function authorize(): bool
    {
        /** @var Admin $admin */
        $admin = $this->user('admin');

        return $admin->store()->doesntExist();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, list<string|Enum|Unique>>
     */
    public function rules(): array
    {
        return [
            'store_name' => ['bail', 'required', 'string', 'max:255'],
            'store_category' => ['bail', 'required', Rule::enum(StoreCategory::class)],
            'currency' => ['bail', 'required', Rule::enum(Currency::class)],
            'store_code' => [
                'bail',
                'required',
                'string',
                'min:'.self::STORE_CODE_MIN_LENGTH,
                'max:255',
                'regex:/[a-zA-Z]/',
                'regex:/[0-9]/',
                'regex:/[^a-zA-Z0-9\s]/u',
                Rule::unique(Store::class, 'store_code'),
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
            'store_name.required' => 'Store name is required',
            'store_name.string' => 'Store name must be text',
            'store_name.max' => 'Store name must not be longer than 255 characters',
            'store_category.required' => 'Please select a store category',
            'store_category.enum' => 'Store category must be one of: '.implode(', ', array_column(StoreCategory::cases(), 'value')),
            'currency.required' => 'Please select a currency',
            'currency.enum' => 'Currency must be one of: '.implode(', ', array_column(Currency::cases(), 'value')),
            'store_code.required' => 'Store code is required',
            'store_code.string' => self::STORE_CODE_MESSAGE,
            'store_code.min' => self::STORE_CODE_MESSAGE,
            'store_code.max' => 'Store code must not be longer than 255 characters',
            'store_code.regex' => self::STORE_CODE_MESSAGE,
            'store_code.unique' => self::STORE_CODE_TAKEN_MESSAGE,
        ];
    }

    /**
     * Answer 409 Conflict instead of the default 403, as clean JSON.
     *
     * @throws HttpResponseException
     */
    protected function failedAuthorization(): never
    {
        throw new HttpResponseException(response()->json([
            'message' => self::STORE_EXISTS_MESSAGE,
        ], Response::HTTP_CONFLICT));
    }
}

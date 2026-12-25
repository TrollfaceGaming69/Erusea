<?php

namespace App\Http\Requests;

use App\Enums\PaymentMethod;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;

/**
 * Validate the checkout payload sent by the employee point-of-sale screen.
 */
class StoreTransactionRequest extends FormRequest
{
    /**
     * Employees authenticated by the user guard may submit a sale.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules for a new sale.
     *
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'transaction_code' => ['bail', 'required', 'regex:/^[A-Z]{3}[0-9]{3}$/'],
            'payment_method' => ['bail', 'required', Rule::enum(PaymentMethod::class)],
            'items' => ['bail', 'required', 'array', 'min:1', 'max:100'],
            'items.*.id_product' => ['bail', 'required', 'integer', 'distinct'],
            'items.*.quantity' => ['bail', 'required', 'integer', 'min:1'],
            'total' => ['bail', 'required', 'numeric'],
        ];
    }

    /**
     * Get the first validation message for each invalid field.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'transaction_code.required' => 'Order code is required',
            'transaction_code.regex' => 'Order code must be 3 capital letters and 3 digits',
            'payment_method.required' => 'Please choose Cash or Debit',
            'payment_method.enum' => 'Please choose Cash or Debit',
            'items.required' => 'Add at least one product',
            'items.array' => 'The product list is invalid',
            'items.min' => 'Add at least one product',
            'items.max' => 'At most 100 products can be sold at once',
            'items.*.id_product.required' => 'Each line needs a product',
            'items.*.id_product.integer' => 'This product is no longer available',
            'items.*.id_product.distinct' => 'Each product can only be added once',
            'items.*.quantity.required' => 'Quantity is required',
            'items.*.quantity.integer' => 'Quantity must be a whole number',
            'items.*.quantity.min' => 'Quantity must be at least 1',
            'total.required' => 'Order total is required',
            'total.numeric' => 'Order total must be a number',
        ];
    }

    /**
     * Return validation errors as a predictable JSON response.
     *
     * @throws HttpResponseException
     */
    protected function failedValidation(Validator $validator): never
    {
        throw new HttpResponseException(response()->json([
            'message' => 'The sale details are invalid.',
            'errors' => $validator->errors(),
        ], 422));
    }
}

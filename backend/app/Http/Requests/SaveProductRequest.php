<?php

namespace App\Http\Requests;

use App\Http\Controllers\ProductController;
use App\Http\Requests\Concerns\UsesCurrentStore;
use App\Http\Requests\Concerns\ValidatesImage;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Validate a new product, or changes to one, against the rules in
 * frontend/src/components/overlays/AddProduct.tsx, with the same messages.
 *
 * - Creating needs a name, a category, a price and a unit. Stock starts at
 *   0 when it isn't sent. When editing, a field that isn't sent stays as
 *   it is.
 * - The category must belong to the same store.
 * - The price is above 0 with at most 2 decimals, and fits the
 *   product_details.price column (up to 9,999,999,999,999.99).
 * - "image" replaces the current image; "remove_image" (true) clears it.
 *
 * Each field reports only its first failed rule.
 */
class SaveProductRequest extends FormRequest
{
    use UsesCurrentStore;
    use ValidatesImage;

    /**
     * The message for a missing or unknown category.
     */
    public const CATEGORY_MESSAGE = 'Please select a category';

    /**
     * The message for any broken price rule.
     */
    public const PRICE_MESSAGE = 'Please enter a valid price';

    /**
     * The message for any broken stock rule.
     */
    public const STOCK_MESSAGE = 'Stock must be a whole number of 0 or more';

    /**
     * Prices must be below this, so they fit DECIMAL(15, 2).
     */
    public const PRICE_LIMIT = 10_000_000_000_000;

    /**
     * The largest stock the integer column can hold.
     */
    public const STOCK_MAX = 2_147_483_647;

    /**
     * The longest unit the product_details table can store.
     */
    public const UNIT_MAX_LENGTH = 50;

    /**
     * The longest description accepted.
     */
    public const DESCRIPTION_MAX_LENGTH = 1000;

    /**
     * When editing, allow the request only for a product of the store, so
     * another store's product gets 404 before its fields are checked. The
     * routes' middleware already checked who may change the inventory.
     */
    public function authorize(): bool
    {
        return $this->isCreating() || $this->store()->products()->whereKey($this->route('id'))->exists();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, list<string|Closure>>
     */
    public function rules(): array
    {
        $presence = $this->isCreating() ? ['required'] : ['sometimes', 'required'];

        return [
            'id_cat' => ['bail', ...$presence, 'integer', $this->categoryIsInStore(...)],
            'product_name' => ['bail', ...$presence, 'string', 'max:255'],
            'price' => ['bail', ...$presence, 'numeric', 'decimal:0,2', 'gt:0', 'lt:'.self::PRICE_LIMIT],
            'stock' => ['bail', 'sometimes', 'required', 'integer', 'min:0', 'max:'.self::STOCK_MAX],
            'measurement_unit' => ['bail', ...$presence, 'string', 'max:'.self::UNIT_MAX_LENGTH],
            'desc' => ['bail', 'nullable', 'string', 'max:'.self::DESCRIPTION_MAX_LENGTH],
            'image' => $this->imageRules(),
            'remove_image' => ['bail', 'sometimes', 'boolean'],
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
            'id_cat.required' => self::CATEGORY_MESSAGE,
            'id_cat.integer' => self::CATEGORY_MESSAGE,
            'product_name.required' => 'Product name is required',
            'product_name.string' => 'Product name must be text',
            'product_name.max' => 'Product name must not be longer than 255 characters',
            'price.required' => self::PRICE_MESSAGE,
            'price.numeric' => self::PRICE_MESSAGE,
            'price.decimal' => self::PRICE_MESSAGE,
            'price.gt' => self::PRICE_MESSAGE,
            'price.lt' => self::PRICE_MESSAGE,
            'stock.required' => self::STOCK_MESSAGE,
            'stock.integer' => self::STOCK_MESSAGE,
            'stock.min' => self::STOCK_MESSAGE,
            'stock.max' => self::STOCK_MESSAGE,
            'measurement_unit.required' => 'Unit is required',
            'measurement_unit.string' => 'Unit must be text',
            'measurement_unit.max' => 'Unit must not be longer than '.self::UNIT_MAX_LENGTH.' characters',
            'desc.string' => 'Description must be text',
            'desc.max' => 'Description must not be longer than '.self::DESCRIPTION_MAX_LENGTH.' characters',
            ...$this->imageMessages(),
        ];
    }

    /**
     * Answer 404 instead of the default 403, as clean JSON.
     *
     * @throws HttpResponseException
     */
    protected function failedAuthorization(): never
    {
        throw new HttpResponseException(response()->json([
            'message' => ProductController::NOT_FOUND_MESSAGE,
        ], Response::HTTP_NOT_FOUND));
    }

    /**
     * Fail when the category isn't one of the store's own.
     */
    private function categoryIsInStore(string $attribute, mixed $value, Closure $fail): void
    {
        if ($this->store()->categories()->whereKey($value)->doesntExist()) {
            $fail(self::CATEGORY_MESSAGE);
        }
    }
}

<?php

namespace App\Http\Requests;

use App\Http\Controllers\CategoryController;
use App\Http\Requests\Concerns\UsesCurrentStore;
use App\Http\Requests\Concerns\ValidatesImage;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Validate a new category, or changes to one, against the rules in
 * frontend/src/components/overlays/AddCategory.tsx, with the same messages.
 *
 * - Creating needs a name and a unit. When editing, a field that isn't sent
 *   stays as it is.
 * - The name must not match another category of the store in any letter
 *   case. Checking it here gives the same answer on SQLite and MySQL.
 * - "image" replaces the current image; "remove_image" (true) clears it.
 *
 * Each field reports only its first failed rule.
 */
class SaveCategoryRequest extends FormRequest
{
    use UsesCurrentStore;
    use ValidatesImage;

    /**
     * The message for a name another category of the store already uses.
     */
    public const NAME_TAKEN_MESSAGE = 'Category already exists';

    /**
     * The longest unit the categories table can store.
     */
    public const UNIT_MAX_LENGTH = 50;

    /**
     * The longest description accepted.
     */
    public const DESCRIPTION_MAX_LENGTH = 1000;

    /**
     * When editing, allow the request only for a category of the store, so
     * another store's category gets 404 before its fields are checked. The
     * routes' middleware already checked who may change the inventory.
     */
    public function authorize(): bool
    {
        return $this->isCreating() || $this->store()->categories()->whereKey($this->route('id'))->exists();
    }

    /**
     * Answer 404 instead of the default 403, as clean JSON.
     *
     * @throws HttpResponseException
     */
    protected function failedAuthorization(): never
    {
        throw new HttpResponseException(response()->json([
            'message' => CategoryController::NOT_FOUND_MESSAGE,
        ], Response::HTTP_NOT_FOUND));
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
            'category_name' => ['bail', ...$presence, 'string', 'max:255', $this->nameIsFree(...)],
            'unit' => ['bail', ...$presence, 'string', 'max:'.self::UNIT_MAX_LENGTH],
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
            'category_name.required' => 'Category name is required',
            'category_name.string' => 'Category name must be text',
            'category_name.max' => 'Category name must not be longer than 255 characters',
            'unit.required' => 'Unit is required',
            'unit.string' => 'Unit must be text',
            'unit.max' => 'Unit must not be longer than '.self::UNIT_MAX_LENGTH.' characters',
            'desc.string' => 'Description must be text',
            'desc.max' => 'Description must not be longer than '.self::DESCRIPTION_MAX_LENGTH.' characters',
            ...$this->imageMessages(),
        ];
    }

    /**
     * The error for a name that was taken between validation and saving,
     * for example by a double-clicked Save button.
     */
    public static function nameTakenException(): ValidationException
    {
        return ValidationException::withMessages(['category_name' => self::NAME_TAKEN_MESSAGE]);
    }

    /**
     * Fail when another category of the store has this name in any letter
     * case. When editing, the category's own name doesn't count.
     */
    private function nameIsFree(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            return;
        }

        $isTaken = $this->store()->categories()
            ->whereRaw('LOWER(category_name) = ?', [mb_strtolower($value)])
            ->when(! $this->isCreating(), fn ($query) => $query->whereKeyNot($this->route('id')))
            ->exists();

        if ($isTaken) {
            $fail(self::NAME_TAKEN_MESSAGE);
        }
    }
}

<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\SavesWithImage;
use App\Http\Requests\SaveCategoryRequest;
use App\Http\Resources\CategoryResource;
use App\Models\Category;
use App\Services\ImageKit;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets everyone in a store see its product categories, and lets admins and
 * employees with the Manage Inventory permission add, edit and delete them.
 * The same actions serve the admin routes and the employee routes, and
 * always work on the logged-in account's own store, so other stores'
 * categories get 404.
 *
 * Images are uploaded to ImageKit before the database is changed. A file
 * that a category no longer uses is deleted from ImageKit after the change
 * is saved.
 */
class CategoryController extends Controller
{
    use SavesWithImage;

    /**
     * The message for a category ID that isn't in the store.
     */
    public const NOT_FOUND_MESSAGE = 'No category with this ID in your store.';

    /**
     * List the store's categories by name.
     */
    public function index(Request $request): JsonResponse
    {
        $categories = $this->currentStore($request)->categories()
            ->orderBy('category_name')
            ->orderBy('id_cat')
            ->get();

        return response()->json([
            'message' => 'Categories of your store.',
            'data' => CategoryResource::collection($categories),
        ]);
    }

    /**
     * Add a category, with an image if one is sent.
     */
    public function store(SaveCategoryRequest $request, ImageKit $imageKit): JsonResponse
    {
        $store = $this->currentStore($request);
        $name = $request->validated('category_name');

        $category = $this->saveWithImage(
            $imageKit,
            $request->file('image'),
            ImageKit::CATEGORIES_FOLDER,
            "store-{$store->id_store}-{$name}",
            function (?array $image) use ($request, $store): Category {
                try {
                    return $store->categories()->create([
                        ...$request->safe()->only(['category_name', 'unit', 'desc']),
                        'img_url' => $image['url'] ?? null,
                        'img_file_id' => $image['file_id'] ?? null,
                    ]);
                } catch (UniqueConstraintViolationException) {
                    throw SaveCategoryRequest::nameTakenException();
                }
            },
        );

        return response()->json([
            'message' => 'Category created.',
            'data' => new CategoryResource($category),
        ], Response::HTTP_CREATED);
    }

    /**
     * Change a category's name, unit, description or image. Fields that
     * aren't sent stay as they are.
     *
     * The row is locked while it changes, so two edits arriving together
     * can't both think they replaced the same old image.
     */
    public function update(SaveCategoryRequest $request, ImageKit $imageKit, string $id): JsonResponse
    {
        $store = $this->currentStore($request);
        $category = $store->categories()->find($id) ?? throw $this->notFound();
        $removesImage = $request->boolean('remove_image');
        $name = $request->validated('category_name') ?? $category->category_name;

        [$category, $replacedFileId] = $this->saveWithImage(
            $imageKit,
            $request->file('image'),
            ImageKit::CATEGORIES_FOLDER,
            "store-{$store->id_store}-{$name}",
            fn (?array $image): array => DB::transaction(function () use ($request, $store, $id, $image, $removesImage): array {
                $category = $store->categories()->lockForUpdate()->find($id) ?? throw $this->notFound();
                $oldFileId = $category->img_file_id;
                $attributes = $request->safe()->only(['category_name', 'unit', 'desc']);

                if ($image !== null || $removesImage) {
                    $attributes['img_url'] = $image['url'] ?? null;
                    $attributes['img_file_id'] = $image['file_id'] ?? null;
                }

                try {
                    $category->update($attributes);
                } catch (UniqueConstraintViolationException) {
                    throw SaveCategoryRequest::nameTakenException();
                }

                return [$category, $oldFileId !== $category->img_file_id ? $oldFileId : null];
            }),
        );

        $imageKit->delete($replacedFileId);

        return response()->json([
            'message' => 'Category updated.',
            'data' => new CategoryResource($category),
        ]);
    }

    /**
     * Delete a category with all its products, then their images.
     */
    public function destroy(Request $request, ImageKit $imageKit, string $id): JsonResponse
    {
        $store = $this->currentStore($request);

        /** @var Collection<int, ?string> $fileIds */
        $fileIds = DB::transaction(function () use ($store, $id): Collection {
            $category = $store->categories()->lockForUpdate()->find($id) ?? throw $this->notFound();

            $fileIds = $category->products()->pluck('img_file_id')->push($category->img_file_id);
            $category->delete();

            return $fileIds;
        });

        $imageKit->deleteMany($fileIds);

        return response()->json([
            'message' => 'Category deleted.',
            'data' => null,
        ]);
    }

    /**
     * The 404 answer for a category that isn't in the store.
     */
    private function notFound(): HttpResponseException
    {
        return new HttpResponseException(response()->json([
            'message' => self::NOT_FOUND_MESSAGE,
        ], Response::HTTP_NOT_FOUND));
    }
}

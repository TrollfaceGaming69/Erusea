<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\SavesWithImage;
use App\Http\Requests\SaveProductRequest;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use App\Services\ImageKit;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets everyone in a store see its products, and lets admins and employees
 * with the Manage Inventory permission add, edit and delete them. The same
 * actions serve the admin routes and the employee routes, and always work
 * on the logged-in account's own store, so other stores' products get 404.
 *
 * A product's name, category, description and image are saved on the
 * product, and its price, stock and unit on its one detail row. Both are
 * written in one transaction. Images are uploaded to ImageKit before the
 * database is changed, and a file the product no longer uses is deleted
 * after the change is saved.
 */
class ProductController extends Controller
{
    use SavesWithImage;

    /**
     * The message for a product ID that isn't in the store.
     */
    public const NOT_FOUND_MESSAGE = 'No product with this ID in your store.';

    /**
     * The fields saved on the product row.
     */
    private const PRODUCT_FIELDS = ['id_cat', 'product_name', 'desc'];

    /**
     * The fields saved on the product's detail row.
     */
    private const DETAIL_FIELDS = ['price', 'stock', 'measurement_unit'];

    /**
     * List every product in the store by name, with its price, stock and
     * unit.
     */
    public function index(Request $request): JsonResponse
    {
        $products = $this->currentStore($request)->products()
            ->with('detail')
            ->orderBy('product_name')
            ->orderBy('id_product')
            ->get();

        return response()->json([
            'message' => 'Products of your store.',
            'data' => ProductResource::collection($products),
        ]);
    }

    /**
     * Add a product with its price, stock and unit, and an image if one is
     * sent.
     */
    public function store(SaveProductRequest $request, ImageKit $imageKit): JsonResponse
    {
        $store = $this->currentStore($request);
        $name = $request->validated('product_name');

        $product = $this->saveWithImage(
            $imageKit,
            $request->file('image'),
            ImageKit::PRODUCTS_FOLDER,
            "store-{$store->id_store}-{$name}",
            fn (?array $image): Product => DB::transaction(function () use ($request, $store, $image): Product {
                $product = $store->products()->create([
                    ...$request->safe()->only(self::PRODUCT_FIELDS),
                    'img_url' => $image['url'] ?? null,
                    'img_file_id' => $image['file_id'] ?? null,
                ]);

                $product->setRelation('detail', $product->detail()->create([
                    'stock' => 0,
                    ...$request->safe()->only(self::DETAIL_FIELDS),
                ]));

                return $product;
            }),
        );

        return response()->json([
            'message' => 'Product created.',
            'data' => new ProductResource($product),
        ], Response::HTTP_CREATED);
    }

    /**
     * Change any of a product's fields. Fields that aren't sent stay as they
     * are.
     *
     * The row is locked while it changes, so two edits arriving together
     * can't both think they replaced the same old image.
     */
    public function update(SaveProductRequest $request, ImageKit $imageKit, string $id): JsonResponse
    {
        $store = $this->currentStore($request);
        $product = $store->products()->find($id) ?? throw $this->notFound();
        $removesImage = $request->boolean('remove_image');
        $name = $request->validated('product_name') ?? $product->product_name;

        [$product, $replacedFileId] = $this->saveWithImage(
            $imageKit,
            $request->file('image'),
            ImageKit::PRODUCTS_FOLDER,
            "store-{$store->id_store}-{$name}",
            fn (?array $image): array => DB::transaction(function () use ($request, $store, $id, $image, $removesImage): array {
                $product = $store->products()->lockForUpdate()->find($id) ?? throw $this->notFound();
                $oldFileId = $product->img_file_id;
                $attributes = $request->safe()->only(self::PRODUCT_FIELDS);

                if ($image !== null || $removesImage) {
                    $attributes['img_url'] = $image['url'] ?? null;
                    $attributes['img_file_id'] = $image['file_id'] ?? null;
                }

                $product->update($attributes);
                $product->setRelation('detail', $product->detail()->updateOrCreate(
                    [],
                    $request->safe()->only(self::DETAIL_FIELDS),
                ));

                return [$product, $oldFileId !== $product->img_file_id ? $oldFileId : null];
            }),
        );

        $imageKit->delete($replacedFileId);

        return response()->json([
            'message' => 'Product updated.',
            'data' => new ProductResource($product),
        ]);
    }

    /**
     * Delete a product with its price, stock and unit, then its image.
     */
    public function destroy(Request $request, ImageKit $imageKit, string $id): JsonResponse
    {
        $store = $this->currentStore($request);

        $fileId = DB::transaction(function () use ($store, $id): ?string {
            $product = $store->products()->lockForUpdate()->find($id) ?? throw $this->notFound();
            $product->delete();

            return $product->img_file_id;
        });

        $imageKit->delete($fileId);

        return response()->json([
            'message' => 'Product deleted.',
            'data' => null,
        ]);
    }

    /**
     * The 404 answer for a product that isn't in the store.
     */
    private function notFound(): HttpResponseException
    {
        return new HttpResponseException(response()->json([
            'message' => self::NOT_FOUND_MESSAGE,
        ], Response::HTTP_NOT_FOUND));
    }
}

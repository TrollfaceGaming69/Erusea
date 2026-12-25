<?php

namespace App\Http\Resources;

use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A product as the API returns it, with the price, stock and unit from its
 * detail row. "price" is a number, such as 45000 or 12500.5. "img_url" is
 * the ImageKit URL of its image, or null without one. The ImageKit file ID
 * is never included.
 *
 * @mixin Product
 */
class ProductResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $detail = $this->detail;

        return [
            'id' => $this->id_product,
            'id_cat' => (int) $this->id_cat,
            'product_name' => $this->product_name,
            'desc' => $this->desc,
            'img_url' => $this->img_url,
            'price' => $detail === null ? null : (float) $detail->price,
            'stock' => $detail?->stock,
            'measurement_unit' => $detail?->measurement_unit,
        ];
    }
}

<?php

namespace App\Http\Resources;

use App\Models\Category;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A product category as the API returns it. "img_url" is the ImageKit URL
 * of its image, or null without one. The ImageKit file ID is never
 * included.
 *
 * @mixin Category
 */
class CategoryResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id_cat,
            'category_name' => $this->category_name,
            'unit' => $this->unit,
            'desc' => $this->desc,
            'img_url' => $this->img_url,
        ];
    }
}

<?php

namespace App\Http\Resources;

use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A store as the API returns it.
 *
 * @mixin Store
 */
class StoreResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id_store,
            'store_name' => $this->store_name,
            'store_code' => $this->store_code,
            'store_category' => $this->store_category->value,
            'currency' => $this->currency->value,
        ];
    }
}

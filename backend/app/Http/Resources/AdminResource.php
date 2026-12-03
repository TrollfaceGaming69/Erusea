<?php

namespace App\Http\Resources;

use App\Models\Admin;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An admin as the API returns it. The password and remember token are never
 * included. "store" is null until the admin creates their store.
 *
 * @mixin Admin
 */
class AdminResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id_admin,
            'name' => $this->name,
            'email' => $this->email,
            'store' => $this->store === null ? null : new StoreResource($this->store),
        ];
    }
}

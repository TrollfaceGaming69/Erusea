<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A pending applicant as their store's admin sees them before deciding.
 * The password and remember token are never included.
 *
 * @mixin User
 */
class ApplicantResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id_user,
            'name' => $this->name,
            'email' => $this->email,
            'applied_at' => $this->created_at,
        ];
    }
}

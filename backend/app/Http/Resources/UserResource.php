<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An employee's own account as the API returns it. "status" is "pending"
 * until the store's admin approves the account. "role" and "phone_num" come
 * from the employee record and stay null until the admin sets them.
 * "permissions" lists what the admin has allowed, in the Manage Employee
 * overlay's order, and is empty while the account is pending. The
 * password and remember token are never included.
 *
 * @mixin User
 */
class UserResource extends JsonResource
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
            'status' => $this->status->value,
            'role' => $this->employee?->role?->value,
            'phone_num' => $this->employee?->phone_num,
            'permissions' => $this->employee?->orderedPermissions() ?? [],
            'store' => new StoreResource($this->store),
        ];
    }
}

<?php

namespace App\Http\Resources;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An employee as their store's admin sees them. The name and email are read
 * from the linked user. "status" is "Active" when the employee made a request
 * within the last User::ACTIVE_WINDOW_MINUTES minutes, otherwise "Inactive".
 * "role" and "phone_num" stay null until the admin sets them, and
 * "joined_at" is when the admin approved them. "shifts" lists the working
 * days Monday first (a missing day is a day off), "permissions" the granted
 * permissions, and "attendance" the last Employee::ATTENDANCE_HISTORY_DAYS
 * days newest first.
 *
 * @mixin Employee
 */
class EmployeeResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var User $user */
        $user = $this->user;

        return [
            'id' => $this->id_employee,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $this->role?->value,
            'phone_num' => $this->phone_num,
            'status' => $user->isActive() ? 'Active' : 'Inactive',
            'joined_at' => $this->created_at,
            'shifts' => $this->orderedShifts(),
            'permissions' => $this->orderedPermissions(),
            'attendance' => $this->attendanceHistory(),
        ];
    }
}

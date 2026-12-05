<?php

namespace App\Models;

use App\Enums\Permission;
use Database\Factories\EmployeePermissionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A permission an admin has granted an employee.
 */
#[Table(key: 'id_permission')]
#[Fillable(['id_employee', 'permission'])]
class EmployeePermission extends Model
{
    /** @use HasFactory<EmployeePermissionFactory> */
    use HasFactory;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'permission' => Permission::class,
        ];
    }

    /**
     * The employee who has this permission.
     *
     * @return BelongsTo<Employee, $this>
     */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'id_employee', 'id_employee');
    }
}

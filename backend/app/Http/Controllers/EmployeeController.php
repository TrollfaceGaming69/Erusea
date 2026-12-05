<?php

namespace App\Http\Controllers;

use App\Http\Requests\UpdateEmployeeRequest;
use App\Http\Resources\EmployeeResource;
use App\Models\Employee;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets an admin see and manage their store's employees. Lookups are limited
 * to the admin's own store, so other stores' employees get 404.
 */
class EmployeeController extends Controller
{
    /**
     * List the store's employees in the order they joined.
     */
    public function index(Request $request): JsonResponse
    {
        $employees = $this->adminStore($request)->employees()
            ->with($this->employeeDetails())
            ->orderBy('employees.created_at')
            ->orderBy('employees.id_employee')
            ->get();

        return response()->json([
            'message' => 'Employees of your store.',
            'data' => EmployeeResource::collection($employees),
        ]);
    }

    /**
     * Change an employee's role, phone number, shifts or permissions.
     *
     * Everything is saved in one transaction with the employee's row locked,
     * so two saves arriving together can't mix their shifts.
     */
    public function update(UpdateEmployeeRequest $request, string $id): JsonResponse
    {
        $employee = $this->adminStore($request)->employees()->find($id);

        if ($employee === null) {
            return response()->json([
                'message' => 'No employee with this ID works in your store.',
            ], Response::HTTP_NOT_FOUND);
        }

        DB::transaction(function () use ($request, $employee): void {
            Employee::query()->whereKey($employee->getKey())->lockForUpdate()->first();

            $employee->update($request->safe()->only(['role', 'phone_num']));

            if ($request->has('shifts')) {
                $this->saveShifts($employee, $request->validated('shifts'));
            }

            if ($request->has('permissions')) {
                $this->savePermissions($employee, $request->validated('permissions'));
            }
        });

        $employee->load($this->employeeDetails());

        return response()->json([
            'message' => 'Employee updated.',
            'data' => new EmployeeResource($employee),
        ]);
    }

    /**
     * The relations the employee resource needs, with attendance limited to
     * the history window.
     *
     * @return array<int|string, string|callable>
     */
    private function employeeDetails(): array
    {
        return [
            'user',
            'shifts',
            'permissions',
            'attendances' => fn (HasMany $query): HasMany => $query->where('date', '>=', Employee::attendanceHistoryStart()),
        ];
    }

    /**
     * Replace the employee's weekly schedule. Unchanged days keep their row,
     * so their absences keep counting from the day they were first scheduled.
     *
     * @param  list<array{day: string, start_time: string, end_time: string}>  $shifts
     */
    private function saveShifts(Employee $employee, array $shifts): void
    {
        $employee->shifts()->whereNotIn('day', array_column($shifts, 'day'))->delete();

        foreach ($shifts as $shift) {
            $employee->shifts()->updateOrCreate(
                ['day' => $shift['day']],
                ['start_time' => $shift['start_time'], 'end_time' => $shift['end_time']],
            );
        }
    }

    /**
     * Replace the employee's permissions with the given list.
     *
     * @param  list<string>  $permissions
     */
    private function savePermissions(Employee $employee, array $permissions): void
    {
        $employee->permissions()->whereNotIn('permission', $permissions)->delete();

        foreach ($permissions as $permission) {
            $employee->permissions()->firstOrCreate(['permission' => $permission]);
        }
    }
}

<?php

namespace App\Http\Controllers;

use App\Http\Requests\UpdateEmployeeRequest;
use App\Http\Resources\EmployeeResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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
            ->with('user')
            ->orderBy('employees.created_at')
            ->orderBy('employees.id_employee')
            ->get();

        return response()->json([
            'message' => 'Employees of your store.',
            'data' => EmployeeResource::collection($employees),
        ]);
    }

    /**
     * Set an employee's role, phone number or both.
     */
    public function update(UpdateEmployeeRequest $request, string $id): JsonResponse
    {
        $employee = $this->adminStore($request)->employees()->with('user')->find($id);

        if ($employee === null) {
            return response()->json([
                'message' => 'No employee with this ID works in your store.',
            ], Response::HTTP_NOT_FOUND);
        }

        $employee->update($request->validated());

        return response()->json([
            'message' => 'Employee updated.',
            'data' => new EmployeeResource($employee),
        ]);
    }
}

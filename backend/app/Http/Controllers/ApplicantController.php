<?php

namespace App\Http\Controllers;

use App\Enums\UserStatus;
use App\Http\Resources\ApplicantResource;
use App\Http\Resources\EmployeeResource;
use App\Models\Employee;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets an admin review the people who registered with their store's code.
 * Every lookup is limited to the admin's own store and to pending
 * applicants, so other stores' applicants and approved employees get 404.
 */
class ApplicantController extends Controller
{
    /**
     * List the store's pending applicants, oldest registration first.
     */
    public function index(Request $request): JsonResponse
    {
        $applicants = $this->adminStore($request)->applicants()
            ->oldest()
            ->orderBy('id_user')
            ->get();

        return response()->json([
            'message' => 'Applicants waiting for approval.',
            'data' => ApplicantResource::collection($applicants),
        ]);
    }

    /**
     * Approve an applicant and create their employee record, without a role
     * or phone number yet. They can log in from now on.
     *
     * The applicant's row stays locked until the transaction ends, so a
     * double-clicked button approves them once and the second request gets
     * 404 instead of creating a second employee record.
     */
    public function approve(Request $request, string $id): JsonResponse
    {
        $store = $this->adminStore($request);

        $employee = DB::transaction(function () use ($store, $id): ?Employee {
            $applicant = $store->applicants()->lockForUpdate()->find($id);

            if ($applicant === null) {
                return null;
            }

            $applicant->update(['status' => UserStatus::Approved]);

            return $applicant->employee()->create()->setRelation('user', $applicant);
        });

        if ($employee === null) {
            return $this->applicantNotFound();
        }

        return response()->json([
            'message' => 'Applicant approved. They can now log in.',
            'data' => new EmployeeResource($employee),
        ]);
    }

    /**
     * Decline an applicant by deleting their registration, so they can
     * register again, for example with the right store code.
     *
     * The delete only matches a pending applicant, so it can never remove an
     * employee who was approved a moment earlier.
     */
    public function decline(Request $request, string $id): JsonResponse
    {
        $deletedCount = $this->adminStore($request)->applicants()->whereKey($id)->delete();

        if ($deletedCount === 0) {
            return $this->applicantNotFound();
        }

        return response()->json([
            'message' => 'Applicant declined. Their registration was deleted.',
            'data' => null,
        ]);
    }

    /**
     * Respond to an ID that isn't a pending applicant of the admin's store.
     */
    private function applicantNotFound(): JsonResponse
    {
        return response()->json([
            'message' => 'No applicant with this ID is waiting for approval in your store.',
        ], Response::HTTP_NOT_FOUND);
    }
}

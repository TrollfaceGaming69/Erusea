<?php

namespace App\Http\Controllers;

use App\Http\Requests\CreateStoreRequest;
use App\Http\Resources\StoreResource;
use App\Models\Admin;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Store endpoints for the logged-in admin.
 */
class StoreController extends Controller
{
    /**
     * Create the admin's one store.
     *
     * Two requests can pass validation at the same moment, for example when
     * the button is double-clicked. The database's unique indexes then reject
     * the second insert, and that request gets the answer it would have got
     * a moment later: 409 if the admin's store now exists, otherwise a taken
     * store code. The new store is also attached to the logged-in admin, so
     * later reads of $admin->store in the same process see it.
     *
     * @throws ValidationException
     */
    public function store(CreateStoreRequest $request): JsonResponse
    {
        /** @var Admin $admin */
        $admin = $request->user('admin');

        try {
            $store = $admin->store()->create($request->validated());
        } catch (UniqueConstraintViolationException) {
            if ($admin->store()->exists()) {
                return response()->json([
                    'message' => CreateStoreRequest::STORE_EXISTS_MESSAGE,
                ], Response::HTTP_CONFLICT);
            }

            throw ValidationException::withMessages([
                'store_code' => CreateStoreRequest::STORE_CODE_TAKEN_MESSAGE,
            ]);
        }

        $admin->setRelation('store', $store);

        return response()->json([
            'message' => 'Store created.',
            'data' => new StoreResource($store),
        ], Response::HTTP_CREATED);
    }
}

<?php

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterAccountRequest;
use App\Http\Requests\RegisterAdminRequest;
use App\Http\Resources\AdminResource;
use App\Models\Admin;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Registration and session endpoints for store admins. Admins use the
 * "admin" session guard, separate from the employees' "web" guard.
 */
class AdminAuthController extends Controller
{
    /**
     * Create a store owner's account and log them in, so they can go on to
     * create their store.
     *
     * Two registrations can pass validation at the same moment, for example
     * when the button is double-clicked. The unique email index then rejects
     * the second insert, and that request gets the "already registered"
     * message instead of a server error.
     *
     * @throws ValidationException
     */
    public function register(RegisterAdminRequest $request): JsonResponse
    {
        try {
            $admin = Admin::create($request->accountAttributes());
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages([
                'email' => RegisterAccountRequest::EMAIL_TAKEN_MESSAGE,
            ]);
        }

        Auth::guard('admin')->login($admin);
        $request->session()->regenerate();

        return $this->adminResponse('Admin account created.', $admin, Response::HTTP_CREATED);
    }

    /**
     * Log an admin in with their email and password.
     *
     * @throws ValidationException
     */
    public function login(LoginRequest $request): JsonResponse
    {
        if (! Auth::guard('admin')->attempt($request->credentials(), $request->shouldRemember())) {
            throw ValidationException::withMessages([
                'email' => LoginRequest::INVALID_CREDENTIALS_MESSAGE,
            ]);
        }

        $request->session()->regenerate();

        /** @var Admin $admin */
        $admin = Auth::guard('admin')->user();

        return $this->adminResponse('Logged in.', $admin);
    }

    /**
     * End the admin session. Keeps the shared session alive if an employee is
     * still logged in on the "web" guard in another tab.
     */
    public function logout(Request $request): JsonResponse
    {
        Auth::guard('admin')->logout();
        if (! Auth::guard('web')->check()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json([
            'message' => 'Logged out.',
            'data' => null,
        ]);
    }

    /**
     * Get the logged-in admin and their store, if they have created one.
     */
    public function me(Request $request): JsonResponse
    {
        /** @var Admin $admin */
        $admin = $request->user('admin');

        return $this->adminResponse('Logged in as an admin.', $admin);
    }

    /**
     * Wrap the admin and their store in the API's message-and-data shape.
     */
    private function adminResponse(string $message, Admin $admin, int $status = Response::HTTP_OK): JsonResponse
    {
        $admin->loadMissing('store');

        return response()->json([
            'message' => $message,
            'data' => new AdminResource($admin),
        ], $status);
    }
}

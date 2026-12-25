<?php

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterAccountRequest;
use App\Http\Requests\RegisterUserRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Registration and session endpoints for employees. Employees use the "web"
 * session guard, separate from the admins' "admin" guard.
 */
class UserAuthController extends Controller
{
    /**
     * Register an employee for the store whose code they entered. The account
     * stays pending, and can't log in, until that store's admin approves it.
     *
     * A double-submitted form is handled as in admin registration: the
     * second request gets the "already registered" message.
     *
     * @throws ValidationException
     */
    public function register(RegisterUserRequest $request): JsonResponse
    {
        try {
            $user = $request->storeToJoin()->users()->create($request->accountAttributes());
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages([
                'email' => RegisterAccountRequest::EMAIL_TAKEN_MESSAGE,
            ]);
        }

        return $this->userResponse(
            'Registration received. The store admin needs to approve your account before you can log in.',
            $user,
            Response::HTTP_CREATED,
        );
    }

    /**
     * Log an approved employee in with their email and password.
     *
     * The approval check runs only after the password is confirmed, so a wrong
     * password never reveals that an account is pending.
     *
     * @throws ValidationException
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $isAwaitingApproval = false;

        $isLoggedIn = Auth::guard('web')->attemptWhen(
            $request->credentials(),
            function (User $user) use (&$isAwaitingApproval): bool {
                $isAwaitingApproval = ! $user->isApproved();

                return ! $isAwaitingApproval;
            },
            $request->shouldRemember(),
        );

        if ($isAwaitingApproval) {
            return response()->json([
                'message' => User::AWAITING_APPROVAL_MESSAGE,
            ], Response::HTTP_FORBIDDEN);
        }

        if (! $isLoggedIn) {
            throw ValidationException::withMessages([
                'email' => LoginRequest::INVALID_CREDENTIALS_MESSAGE,
            ]);
        }

        $request->session()->regenerate();

        /** @var User $user */
        $user = Auth::guard('web')->user();
        $user->recordActivity();

        return $this->userResponse('Logged in.', $user);
    }

    /**
     * End the employee session, record today's check-out time and show the
     * employee as Inactive straight away. Keeps the shared session alive if an
     * admin is still logged in on the "admin" guard in another tab.
     */
    public function logout(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('web');
        $user->employee?->recordCheckOut();
        $user->markAsInactive();

        Auth::guard('web')->logout();
        if (! Auth::guard('admin')->check()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json([
            'message' => 'Logged out.',
            'data' => null,
        ]);
    }

    /**
     * Get the logged-in employee with their role, phone number and store.
     */
    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('web');

        return $this->userResponse('Logged in as an employee.', $user);
    }

    /**
     * Wrap the user, their store and their employee record in the API's
     * message-and-data shape.
     */
    private function userResponse(string $message, User $user, int $status = Response::HTTP_OK): JsonResponse
    {
        $user->loadMissing(['store', 'employee.permissions']);

        return response()->json([
            'message' => $message,
            'data' => new UserResource($user),
        ], $status);
    }
}

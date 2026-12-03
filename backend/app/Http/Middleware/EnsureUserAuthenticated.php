<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Let only logged-in, approved employees through. Each request also keeps
 * the employee shown as Active, and makes the "web" guard the default so
 * $request->user() returns the employee.
 */
class EnsureUserAuthenticated
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = Auth::guard('web')->user();

        if (! $user instanceof User) {
            return response()->json([
                'message' => 'You need to log in as an employee first.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if (! $user->isApproved()) {
            return response()->json([
                'message' => User::AWAITING_APPROVAL_MESSAGE,
            ], Response::HTTP_FORBIDDEN);
        }

        Auth::shouldUse('web');
        $user->recordActivity();

        return $next($request);
    }
}

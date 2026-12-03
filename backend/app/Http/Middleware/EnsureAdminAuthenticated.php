<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Let only logged-in store admins through, and make the admin guard the
 * default for the rest of the request so $request->user() returns the admin.
 */
class EnsureAdminAuthenticated
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! Auth::guard('admin')->check()) {
            return response()->json([
                'message' => 'You need to log in as an admin first.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        Auth::shouldUse('admin');

        return $next($request);
    }
}

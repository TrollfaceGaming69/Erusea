<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use Symfony\Component\HttpFoundation\Response;

/**
 * Reject requests that cannot use a login session.
 *
 * Sanctum only starts a session when the Referer or Origin header matches a
 * stateful domain in config/sanctum.php. Without one, there is no session to
 * log in to, so this fails early and tells the client what to send.
 */
class EnsureStatefulRequest
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! EnsureFrontendRequestsAreStateful::fromFrontend($request)) {
            return response()->json([
                'message' => 'This endpoint needs a login session. Send a Referer header from the frontend, such as Referer: http://localhost:5173.',
            ], Response::HTTP_BAD_REQUEST);
        }

        return $next($request);
    }
}

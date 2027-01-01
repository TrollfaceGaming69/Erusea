<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Reject requests that did not come through the Vercel frontend.
 *
 * In production Vercel forwards /api and /sanctum requests to Railway and
 * adds the ORIGIN_SECRET value as the X-Origin-Secret header. Requests sent
 * straight to the Railway URL don't have it. Blocking them also means the
 * X-Forwarded-For header that rate limiting relies on can only come from
 * Vercel. The check is off when no secret is configured, as in local
 * development. The health check stays open for Railway's healthcheck.
 */
class EnsureRequestCameThroughVercel
{
    public const HEADER = 'X-Origin-Secret';

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $secret = config('services.vercel.origin_secret');

        if (! is_string($secret) || $secret === '' || $request->is('api/health')) {
            return $next($request);
        }

        $sentSecret = $request->header(self::HEADER);

        if (! is_string($sentSecret) || ! hash_equals($secret, $sentSecret)) {
            return response()->json([
                'message' => 'Forbidden.',
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}

<?php

namespace App\Http\Middleware;

use App\Models\Admin;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Let through only admins who have created their store. Endpoints such as
 * the applicant list work on the admin's store, so they need it to exist.
 * This runs after auth.admin, which guarantees an admin is logged in.
 */
class EnsureAdminHasStore
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        /** @var Admin $admin */
        $admin = $request->user('admin');

        if ($admin->store === null) {
            return response()->json([
                'message' => 'You need to create your store first.',
            ], Response::HTTP_CONFLICT);
        }

        return $next($request);
    }
}

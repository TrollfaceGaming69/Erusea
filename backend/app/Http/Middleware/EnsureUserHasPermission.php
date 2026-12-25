<?php

namespace App\Http\Middleware;

use App\Enums\Permission;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Let an employee through only if the admin has granted them a permission,
 * for example "user.permission:Manage Inventory". This runs after auth.user,
 * which guarantees an approved employee is logged in.
 */
class EnsureUserHasPermission
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $permission = Permission::from($permission);

        /** @var User $user */
        $user = $request->user('web');

        $isGranted = $user->employee?->permissions()->where('permission', $permission)->exists() ?? false;

        if (! $isGranted) {
            return response()->json([
                'message' => "You don't have permission to {$permission->action()}.",
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}

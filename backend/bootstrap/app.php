<?php

use App\Http\Middleware\EnsureAdminAuthenticated;
use App\Http\Middleware\EnsureAdminHasStore;
use App\Http\Middleware\EnsureRequestCameThroughVercel;
use App\Http\Middleware\EnsureStatefulRequest;
use App\Http\Middleware\EnsureUserAuthenticated;
use App\Http\Middleware\EnsureUserHasPermission;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        /*
         * In production every request passes through Vercel and Railway's
         * proxy. Trust their X-Forwarded-* headers so Laravel sees the
         * visitor's HTTPS scheme, host and IP address. Railway publishes no
         * fixed proxy addresses, so all are trusted. That is safe because
         * EnsureRequestCameThroughVercel first rejects requests that skipped
         * Vercel, so a caller can't fake these headers.
         */
        $middleware->prepend(EnsureRequestCameThroughVercel::class);
        $middleware->trustProxies(at: '*');

        $middleware->statefulApi();

        $middleware->alias([
            'stateful' => EnsureStatefulRequest::class,
            'auth.admin' => EnsureAdminAuthenticated::class,
            'admin.store' => EnsureAdminHasStore::class,
            'auth.user' => EnsureUserAuthenticated::class,
            'user.permission' => EnsureUserHasPermission::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();

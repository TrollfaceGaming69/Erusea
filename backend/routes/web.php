<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web Routes
|--------------------------------------------------------------------------
|
| This backend acts as a JSON API for the React SPA in ../frontend, which is
| served by its own Vite dev server. The stock `welcome` view is not used
| because it renders @vite(...) directives that require a compiled Vite
| manifest inside this container -- and the backend image has no Node
| toolchain. Returning JSON keeps the service self-contained and gives the
| Docker and Railway healthchecks something cheap and meaningful to poll.
|
| With APP_DEBUG off, as in production, only the status is returned, so the
| public URL doesn't reveal versions, the database name or error messages.
|
*/

$status = function () {
    try {
        $connection = DB::connection();
        $connection->getPdo();

        $database = [
            'connected' => true,
            'driver' => $connection->getDriverName(),
            'name' => $connection->getDatabaseName(),
        ];
    } catch (Throwable $e) {
        $database = [
            'connected' => false,
            'error' => $e->getMessage(),
        ];
    }

    $statusCode = $database['connected'] ? 200 : 503;
    $body = ['status' => $database['connected'] ? 'ok' : 'degraded'];

    if (! config('app.debug')) {
        return response()->json($body, $statusCode);
    }

    return response()->json([
        ...$body,
        'app' => config('app.name'),
        'environment' => app()->environment(),
        'laravel' => app()->version(),
        'php' => PHP_VERSION,
        'database' => $database,
    ], $statusCode);
};

Route::get('/', $status);
Route::get('/api/health', $status);

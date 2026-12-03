<?php

use App\Http\Controllers\AdminAuthController;
use App\Http\Controllers\ApplicantController;
use App\Http\Controllers\EmployeeController;
use App\Http\Controllers\StoreController;
use App\Http\Controllers\UserAuthController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| JSON endpoints for the React SPA in ../frontend, served under the /api
| prefix. Requests from the frontend's dev server get session cookies via
| Sanctum (see the stateful domains in config/sanctum.php); the "stateful"
| middleware rejects requests that would not. The Docker healthcheck
| endpoint, /api/health, stays in routes/web.php.
|
*/

Route::prefix('admin')->name('admin.')->middleware('stateful')->group(function (): void {
    Route::middleware('throttle:auth')->group(function (): void {
        Route::post('register', [AdminAuthController::class, 'register'])->name('register');
        Route::post('login', [AdminAuthController::class, 'login'])->name('login');
    });

    Route::middleware('auth.admin')->group(function (): void {
        Route::post('logout', [AdminAuthController::class, 'logout'])->name('logout');
        Route::get('me', [AdminAuthController::class, 'me'])->name('me');
        Route::post('store', [StoreController::class, 'store'])->name('store.store');

        Route::middleware('admin.store')->group(function (): void {
            Route::get('applicants', [ApplicantController::class, 'index'])->name('applicants.index');
            Route::post('applicants/{id}/approve', [ApplicantController::class, 'approve'])
                ->whereNumber('id')
                ->name('applicants.approve');
            Route::post('applicants/{id}/decline', [ApplicantController::class, 'decline'])
                ->whereNumber('id')
                ->name('applicants.decline');

            Route::get('employees', [EmployeeController::class, 'index'])->name('employees.index');
            Route::patch('employees/{id}', [EmployeeController::class, 'update'])
                ->whereNumber('id')
                ->name('employees.update');
        });
    });
});

Route::prefix('user')->name('user.')->middleware('stateful')->group(function (): void {
    Route::middleware('throttle:auth')->group(function (): void {
        Route::post('register', [UserAuthController::class, 'register'])->name('register');
        Route::post('login', [UserAuthController::class, 'login'])->name('login');
    });

    Route::middleware('auth.user')->group(function (): void {
        Route::post('logout', [UserAuthController::class, 'logout'])->name('logout');
        Route::get('me', [UserAuthController::class, 'me'])->name('me');
    });
});

<?php

use App\Enums\Permission;
use App\Http\Controllers\AdminAuthController;
use App\Http\Controllers\ApplicantController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\EmployeeController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\StoreController;
use App\Http\Controllers\TransactionController;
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

/*
| The inventory routes, shared by admins and employees. Everyone in the
| store can read the inventory. Adding, editing and deleting is for admins
| and for employees with the Manage Inventory permission. Edits that
| include an image are sent as multipart POST with "_method=PATCH",
| because PHP only reads uploaded files from POST requests.
*/

$inventoryReadRoutes = function (): void {
    Route::get('categories', [CategoryController::class, 'index'])->name('categories.index');
    Route::get('products', [ProductController::class, 'index'])->name('products.index');
};

$inventoryChangeRoutes = function (): void {
    Route::post('categories', [CategoryController::class, 'store'])->name('categories.store');
    Route::patch('categories/{id}', [CategoryController::class, 'update'])
        ->whereNumber('id')
        ->name('categories.update');
    Route::delete('categories/{id}', [CategoryController::class, 'destroy'])
        ->whereNumber('id')
        ->name('categories.destroy');

    Route::post('products', [ProductController::class, 'store'])->name('products.store');
    Route::patch('products/{id}', [ProductController::class, 'update'])
        ->whereNumber('id')
        ->name('products.update');
    Route::delete('products/{id}', [ProductController::class, 'destroy'])
        ->whereNumber('id')
        ->name('products.destroy');
};

Route::prefix('admin')->name('admin.')->middleware('stateful')->group(function () use ($inventoryReadRoutes, $inventoryChangeRoutes): void {
    Route::middleware('throttle:auth')->group(function (): void {
        Route::post('register', [AdminAuthController::class, 'register'])->name('register');
        Route::post('login', [AdminAuthController::class, 'login'])->name('login');
    });

    Route::middleware('auth.admin')->group(function () use ($inventoryReadRoutes, $inventoryChangeRoutes): void {
        Route::post('logout', [AdminAuthController::class, 'logout'])->name('logout');
        Route::get('me', [AdminAuthController::class, 'me'])->name('me');
        Route::post('store', [StoreController::class, 'store'])->name('store.store');

        Route::middleware('admin.store')->group(function () use ($inventoryReadRoutes, $inventoryChangeRoutes): void {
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

            Route::get('transactions', [TransactionController::class, 'index'])->name('transactions.index');
            Route::get('transactions/summary', [TransactionController::class, 'summary'])->name('transactions.summary');

            Route::delete('transactions/{code}', [TransactionController::class, 'destroy'])
                ->where('code', '[A-Z]{3}[0-9]{3}')
                ->name('transactions.destroy');

            Route::get('transactions/{code}', [TransactionController::class, 'show'])
                ->where('code', '[A-Z]{3}[0-9]{3}')
                ->name('transactions.show');

            $inventoryReadRoutes();
            $inventoryChangeRoutes();
        });
    });
});

Route::prefix('user')->name('user.')->middleware('stateful')->group(function () use ($inventoryReadRoutes, $inventoryChangeRoutes): void {
    Route::middleware('throttle:auth')->group(function (): void {
        Route::post('register', [UserAuthController::class, 'register'])->name('register');
        Route::post('login', [UserAuthController::class, 'login'])->name('login');
    });

    Route::middleware('auth.user')->group(function () use ($inventoryReadRoutes, $inventoryChangeRoutes): void {
        Route::post('logout', [UserAuthController::class, 'logout'])->name('logout');
        Route::get('me', [UserAuthController::class, 'me'])->name('me');

        Route::get('transactions', [TransactionController::class, 'index'])->name('transactions.index');
        Route::get('transactions/summary', [TransactionController::class, 'summary'])->name('transactions.summary');

        Route::middleware('user.permission:'.Permission::ManageTransaction->value)->group(function (): void {
            Route::delete('transactions/{code}', [TransactionController::class, 'destroy'])
                ->where('code', '[A-Z]{3}[0-9]{3}')
                ->name('transactions.destroy');
        });

        Route::get('transactions/{code}', [TransactionController::class, 'show'])
            ->where('code', '[A-Z]{3}[0-9]{3}')
            ->name('transactions.show');
        Route::post('transactions', [TransactionController::class, 'store'])->name('transactions.store');

        $inventoryReadRoutes();

        Route::middleware('user.permission:'.Permission::ManageInventory->value)->group($inventoryChangeRoutes);
    });
});

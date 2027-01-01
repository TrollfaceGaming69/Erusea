<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureRateLimiting();
    }

    /**
     * Allow 10 register or login attempts per minute for each email and IP
     * address, which slows down password guessing. A second limit of 20 per
     * minute for each email alone stops a caller who changes IP address (or
     * fakes X-Forwarded-For) on every attempt.
     */
    private function configureRateLimiting(): void
    {
        RateLimiter::for('auth', function (Request $request): array {
            $email = $request->input('email');
            $email = is_string($email) ? Str::lower($email) : '';

            return [
                Limit::perMinute(10)->by($email.'|'.$request->ip()),
                Limit::perMinute(20)->by('email:'.$email),
            ];
        });
    }
}

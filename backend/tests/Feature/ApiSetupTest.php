<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class ApiSetupTest extends TestCase
{
    /**
     * Register a throwaway route in the "api" middleware group, which is where
     * Sanctum decides whether a request may use session cookies.
     */
    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware('api')->get('/api/setup-check', fn () => response()->noContent());
    }

    public function test_tests_run_on_an_in_memory_sqlite_database(): void
    {
        $this->assertTrue($this->app->environment('testing'));
        $this->assertSame('sqlite', DB::connection()->getDriverName());
        $this->assertSame(':memory:', DB::connection()->getDatabaseName());
    }

    public function test_csrf_cookie_endpoint_sets_the_xsrf_token_cookie(): void
    {
        $this->get('/sanctum/csrf-cookie')
            ->assertNoContent()
            ->assertCookie('XSRF-TOKEN');
    }

    public function test_api_requests_from_the_frontend_dev_server_get_session_cookies(): void
    {
        foreach (['http://localhost:5173', 'http://127.0.0.1:5173'] as $frontendUrl) {
            $this->withHeader('Referer', $frontendUrl.'/login')
                ->get('/api/setup-check')
                ->assertNoContent()
                ->assertCookie('XSRF-TOKEN');
        }
    }

    /**
     * In production SANCTUM_STATEFUL_DOMAINS holds the Vercel host without a
     * scheme, and the frontend is served over HTTPS.
     */
    public function test_api_requests_from_the_production_frontend_get_session_cookies(): void
    {
        config(['sanctum.stateful' => ['erusea.vercel.app']]);

        $this->withHeader('Referer', 'https://erusea.vercel.app/login')
            ->get('/api/setup-check')
            ->assertNoContent()
            ->assertCookie('XSRF-TOKEN');
    }

    public function test_api_requests_from_other_sites_get_no_session_cookies(): void
    {
        $this->withHeader('Referer', 'https://example.com/')
            ->get('/api/setup-check')
            ->assertNoContent()
            ->assertCookieMissing('XSRF-TOKEN');
    }

    public function test_api_requests_without_a_referer_get_no_session_cookies(): void
    {
        $this->withoutHeader('Referer')
            ->get('/api/setup-check')
            ->assertNoContent()
            ->assertCookieMissing('XSRF-TOKEN');
    }
}

<?php

namespace Tests\Feature;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * In production, requests pass through Vercel and Railway before they reach
 * Laravel. These tests check that Laravel reads the visitor's real scheme,
 * host and IP address from the X-Forwarded-* headers those proxies add.
 */
class TrustedProxyTest extends TestCase
{
    /**
     * Register a throwaway route that reports what Laravel sees.
     */
    protected function setUp(): void
    {
        parent::setUp();

        Route::get('/proxy-check', fn (Request $request) => response()->json([
            'secure' => $request->isSecure(),
            'host' => $request->getHost(),
            'ip' => $request->ip(),
        ]));
    }

    public function test_a_request_forwarded_over_https_counts_as_secure(): void
    {
        $this->withHeader('X-Forwarded-Proto', 'https')
            ->get('/proxy-check')
            ->assertOk()
            ->assertJsonPath('secure', true);
    }

    public function test_the_forwarded_host_is_used_as_the_request_host(): void
    {
        $this->withHeader('X-Forwarded-Host', 'erusea.vercel.app')
            ->get('/proxy-check')
            ->assertOk()
            ->assertJsonPath('host', 'erusea.vercel.app');
    }

    public function test_the_visitor_ip_comes_from_the_forwarded_for_header(): void
    {
        $this->withHeader('X-Forwarded-For', '203.0.113.7')
            ->get('/proxy-check')
            ->assertOk()
            ->assertJsonPath('ip', '203.0.113.7');
    }

    public function test_a_request_without_forwarded_headers_is_unchanged(): void
    {
        $this->get('/proxy-check')
            ->assertOk()
            ->assertJsonPath('secure', false)
            ->assertJsonPath('host', 'localhost')
            ->assertJsonPath('ip', '127.0.0.1');
    }
}

<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * In production Vercel forwards /api and /sanctum requests to Railway with
 * a secret X-Origin-Secret header. Requests sent straight to the Railway URL
 * don't have it and are rejected.
 */
class EnsureRequestCameThroughVercelTest extends TestCase
{
    private const SECRET = 'test-origin-secret';

    public function test_a_request_without_the_secret_header_is_forbidden(): void
    {
        config(['services.vercel.origin_secret' => self::SECRET]);

        $this->getJson('/api/admin/me')
            ->assertForbidden()
            ->assertExactJson(['message' => 'Forbidden.']);
    }

    public function test_a_request_with_a_wrong_secret_is_forbidden(): void
    {
        config(['services.vercel.origin_secret' => self::SECRET]);

        $this->withHeader('X-Origin-Secret', 'wrong-secret')
            ->getJson('/api/admin/me')
            ->assertForbidden()
            ->assertExactJson(['message' => 'Forbidden.']);
    }

    public function test_a_request_with_the_right_secret_reaches_the_api(): void
    {
        config(['services.vercel.origin_secret' => self::SECRET]);

        $this->withHeader('X-Origin-Secret', self::SECRET)
            ->getJson('/api/admin/me')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'You need to log in as an admin first.');
    }

    public function test_the_csrf_cookie_endpoint_needs_the_secret_too(): void
    {
        config(['services.vercel.origin_secret' => self::SECRET]);

        $this->get('/sanctum/csrf-cookie')
            ->assertForbidden()
            ->assertCookieMissing('XSRF-TOKEN');
    }

    /**
     * Railway's healthcheck calls the Railway URL directly, without the secret.
     */
    public function test_the_health_check_does_not_need_the_secret(): void
    {
        config(['services.vercel.origin_secret' => self::SECRET]);

        $this->getJson('/api/health')->assertOk();
    }

    public function test_every_request_passes_when_no_secret_is_configured(): void
    {
        config(['services.vercel.origin_secret' => null]);

        $this->getJson('/api/admin/me')->assertUnauthorized();
        $this->get('/sanctum/csrf-cookie')->assertNoContent();
        $this->getJson('/api/health')->assertOk();
    }
}

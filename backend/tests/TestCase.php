<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Http;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    /**
     * The address of the React dev server. Sanctum only gives a login session
     * to requests that come from it.
     */
    protected const FRONTEND_URL = 'http://localhost:5173';

    /**
     * Send every test request with the frontend as its Referer, as a browser
     * on the React app would. Tests about other callers remove or replace it.
     */
    protected function setUp(): void
    {
        parent::setUp();

        $this->withHeader('Referer', self::FRONTEND_URL);

        // No test may reach a real service such as ImageKit. A request that
        // no Http::fake() answers fails the test.
        Http::preventStrayRequests();
        config(['services.imagekit.private_key' => null]);

        // A secret in a local .env would make every request return 403.
        config(['services.vercel.origin_secret' => null]);
    }

    /**
     * Boot the testing helper traits, but only on an in-memory SQLite database.
     *
     * The Docker container exports APP_ENV and DB_* as real environment
     * variables. If phpunit.xml ever stopped overriding them, RefreshDatabase
     * would wipe the MySQL development database, so every test stops here
     * before any trait touches the database.
     *
     * @return array<class-string, class-string>
     *
     * @throws RuntimeException
     */
    protected function setUpTraits(): array
    {
        $usesInMemorySqlite = config('database.default') === 'sqlite'
            && config('database.connections.sqlite.database') === ':memory:';

        if (! $this->app->environment('testing') || ! $usesInMemorySqlite) {
            throw new RuntimeException(sprintf(
                'Tests refuse to run against a real database. Expected APP_ENV=testing and in-memory SQLite, got APP_ENV=%s and DB_CONNECTION=%s.',
                $this->app->environment(),
                config('database.default'),
            ));
        }

        return parent::setUpTraits();
    }
}

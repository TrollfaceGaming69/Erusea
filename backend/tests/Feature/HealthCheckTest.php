<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * "/" and "/api/health" report whether the API can reach its database. With
 * APP_DEBUG off, as in production, they only report the status, so the
 * public URL doesn't reveal versions, the database name or error messages.
 */
class HealthCheckTest extends TestCase
{
    /**
     * Point the default connection at an SQLite file that doesn't exist.
     */
    private function breakTheDatabaseConnection(): void
    {
        config([
            'database.connections.broken' => [
                'driver' => 'sqlite',
                'database' => '/nonexistent/erusea.sqlite',
            ],
            'database.default' => 'broken',
        ]);
    }

    public function test_production_reports_only_the_status(): void
    {
        config(['app.debug' => false]);

        foreach (['/', '/api/health'] as $path) {
            $this->getJson($path)
                ->assertOk()
                ->assertExactJson(['status' => 'ok']);
        }
    }

    public function test_production_hides_the_database_error(): void
    {
        config(['app.debug' => false]);
        $this->breakTheDatabaseConnection();

        $this->getJson('/api/health')
            ->assertServiceUnavailable()
            ->assertExactJson(['status' => 'degraded']);
    }

    public function test_development_reports_the_details(): void
    {
        config(['app.debug' => true]);

        $this->getJson('/api/health')
            ->assertOk()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('database.connected', true)
            ->assertJsonPath('database.driver', 'sqlite')
            ->assertJsonStructure(['app', 'environment', 'laravel', 'php']);
    }

    public function test_development_reports_the_database_error(): void
    {
        config(['app.debug' => true]);
        $this->breakTheDatabaseConnection();

        $this->getJson('/api/health')
            ->assertServiceUnavailable()
            ->assertJsonPath('status', 'degraded')
            ->assertJsonPath('database.connected', false)
            ->assertJsonStructure(['database' => ['error']]);
    }
}

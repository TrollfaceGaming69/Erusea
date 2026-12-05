<?php

namespace App\Models;

use App\Enums\UserStatus;
use Carbon\CarbonInterface;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

/**
 * A person who registered with a store code. They stay pending until the
 * store's admin accepts them, which also gives them an employee record.
 */
#[Table(key: 'id_user')]
#[Fillable(['id_store', 'name', 'email', 'password', 'status', 'last_seen_at'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Minutes after their last request during which a user counts as Active.
     */
    public const ACTIVE_WINDOW_MINUTES = 5;

    /**
     * Seconds that must pass before another request updates last_seen_at,
     * so an Active employee doesn't cause a database write on every request.
     */
    public const LAST_SEEN_UPDATE_INTERVAL_SECONDS = 60;

    /**
     * The message for a user whose account the store's admin hasn't approved.
     */
    public const AWAITING_APPROVAL_MESSAGE = "Your account is waiting for the store admin's approval.";

    /**
     * Default attribute values, matching the database defaults so a newly
     * created user reports its status without being reloaded.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => UserStatus::Pending->value,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'status' => UserStatus::class,
            'last_seen_at' => 'datetime',
        ];
    }

    /**
     * The store whose code the user registered with.
     *
     * @return BelongsTo<Store, $this>
     */
    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'id_store', 'id_store');
    }

    /**
     * The user's employee record, created when the admin accepts them.
     *
     * @return HasOne<Employee, $this>
     */
    public function employee(): HasOne
    {
        return $this->hasOne(Employee::class, 'id_user', 'id_user');
    }

    /**
     * Determine whether the store's admin has accepted the user.
     */
    public function isApproved(): bool
    {
        return $this->status === UserStatus::Approved;
    }

    /**
     * Determine whether the user made a request within the active window.
     */
    public function isActive(): bool
    {
        return $this->last_seen_at !== null
            && $this->last_seen_at->greaterThanOrEqualTo(now()->subMinutes(self::ACTIVE_WINDOW_MINUTES));
    }

    /**
     * Record that the user just made a request, so they count as Active, and
     * check them in if this is their first request of the day.
     *
     * Nothing is saved when the last update was less than a minute ago.
     * updated_at is left alone, so it keeps showing when the account changed.
     */
    public function recordActivity(): void
    {
        $wasSeenRecently = $this->last_seen_at !== null
            && $this->last_seen_at->greaterThan(now()->subSeconds(self::LAST_SEEN_UPDATE_INTERVAL_SECONDS));

        if (! $wasSeenRecently) {
            $this->saveLastSeenAt(now());
            $this->employee?->recordCheckIn();
        }
    }

    /**
     * Show the user as Inactive straight away, as when they log out.
     */
    public function markAsInactive(): void
    {
        $this->saveLastSeenAt(null);
    }

    /**
     * Save last_seen_at without changing updated_at.
     */
    private function saveLastSeenAt(?CarbonInterface $lastSeenAt): void
    {
        $this->last_seen_at = $lastSeenAt;

        static::withoutTimestamps(fn (): bool => $this->save());
    }
}

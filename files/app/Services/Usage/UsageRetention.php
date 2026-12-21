<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Usage;

use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Pterodactyl\Models\Setting;

/**
 * How long usage statistics are kept, as set on the usage page (pterodactyl-style-zh).
 *
 * Hourly detail is always pruned after `hourly_days`. Daily summaries are pruned after
 * `daily_days` only while `daily_auto_delete` is on; off keeps them forever. Without a
 * stored value the environment's defaults apply (config usage.retention), so an install
 * that never opens the setting keeps the 90 days / 2 years it had before.
 *
 * The values are one JSON document in the settings table, read directly rather than through
 * SettingsServiceProvider so they also work when the panel loads its settings from the
 * environment only.
 *
 * @phpstan-type RetentionSettings array{hourly_days: int, daily_auto_delete: bool, daily_days: int}
 * @phpstan-type PruneResult array{at: string, deleted: int}
 */
final class UsageRetention
{
    public const string KEY = 'settings::pterodactyl:usage_retention';

    public const string LAST_PRUNE_KEY = 'settings::pterodactyl:usage_last_prune';

    public const int MIN_HOURLY_DAYS = 1;

    public const int MAX_HOURLY_DAYS = 365;

    public const int MIN_DAILY_DAYS = 1;

    /** Ten years; "keep forever" is the switch, not a large number. */
    public const int MAX_DAILY_DAYS = 3650;

    /** The periods the usage page offers: 30 and 90 days, six months, one, two and five years. */
    public const array DAILY_PRESETS = [30, 90, 180, 365, 730, 1825];

    /**
     * @return RetentionSettings
     */
    public static function defaults(): array
    {
        return [
            'hourly_days' => self::clamp(config()->integer('usage.retention.hourly_days', 90), self::MIN_HOURLY_DAYS, self::MAX_HOURLY_DAYS),
            'daily_auto_delete' => true,
            'daily_days' => self::clamp(config()->integer('usage.retention.daily_days', 730), self::MIN_DAILY_DAYS, self::MAX_DAILY_DAYS),
        ];
    }

    /**
     * The stored settings, normalised: anything missing or malformed falls back to its default.
     *
     * @return RetentionSettings
     */
    public function get(): array
    {
        $values = self::defaults();

        try {
            $raw = Setting::fetch(self::KEY);
        } catch (QueryException) {
            return $values;
        }

        $stored = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
        if (! is_array($stored)) {
            return $values;
        }

        if (is_int($stored['hourly_days'] ?? null)) {
            $values['hourly_days'] = self::clamp($stored['hourly_days'], self::MIN_HOURLY_DAYS, self::MAX_HOURLY_DAYS);
        }

        if (is_bool($stored['daily_auto_delete'] ?? null)) {
            $values['daily_auto_delete'] = $stored['daily_auto_delete'];
        }

        if (is_int($stored['daily_days'] ?? null)) {
            $values['daily_days'] = self::clamp($stored['daily_days'], self::MIN_DAILY_DAYS, self::MAX_DAILY_DAYS);
        }

        return $values;
    }

    /**
     * @param  RetentionSettings  $input  validated by UpdateUsageRetentionRequest
     * @return RetentionSettings
     */
    public function update(array $input): array
    {
        $values = [
            'hourly_days' => self::clamp($input['hourly_days'], self::MIN_HOURLY_DAYS, self::MAX_HOURLY_DAYS),
            'daily_auto_delete' => $input['daily_auto_delete'],
            'daily_days' => self::clamp($input['daily_days'], self::MIN_DAILY_DAYS, self::MAX_DAILY_DAYS),
        ];

        Setting::put(self::KEY, json_encode($values, JSON_THROW_ON_ERROR));

        return $values;
    }

    /**
     * Days of hourly detail to keep.
     */
    public function hourlyDays(): int
    {
        return $this->get()['hourly_days'];
    }

    /**
     * Days of daily summaries to keep, or null to keep them forever.
     */
    public function dailyDays(): ?int
    {
        $settings = $this->get();

        return $settings['daily_auto_delete'] ? $settings['daily_days'] : null;
    }

    /**
     * Remembers the last scheduled prune, so the usage page can show that it runs.
     */
    public function recordPrune(int $deleted, ?CarbonImmutable $at = null): void
    {
        try {
            Setting::put(self::LAST_PRUNE_KEY, json_encode([
                'at' => ($at ?? CarbonImmutable::now())->toIso8601String(),
                'deleted' => $deleted,
            ], JSON_THROW_ON_ERROR));
        } catch (QueryException) {
            // Only informational.
        }
    }

    /**
     * @return PruneResult|null
     */
    public function lastPrune(): ?array
    {
        try {
            $raw = Setting::fetch(self::LAST_PRUNE_KEY);
        } catch (QueryException) {
            return null;
        }

        $stored = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
        if (! is_array($stored) || ! is_string($stored['at'] ?? null) || ! is_int($stored['deleted'] ?? null)) {
            return null;
        }

        return ['at' => $stored['at'], 'deleted' => $stored['deleted']];
    }

    private static function clamp(int $value, int $min, int $max): int
    {
        return max($min, min($max, $value));
    }
}

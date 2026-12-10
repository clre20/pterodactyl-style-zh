<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Usage;

use Carbon\CarbonImmutable;

/**
 * A reporting period in the panel timezone: whole days from `start` up to (not including) `end`.
 * Ranges of up to two days are reported by the hour, longer ones by the day.
 */
final readonly class UsageRange
{
    public const array PRESETS = ['today', 'month', 'year', 'custom'];

    private const int HOURLY_MAX_DAYS = 2;

    private function __construct(
        public string $preset,
        public CarbonImmutable $start,
        public CarbonImmutable $end,
    ) {}

    /**
     * @param  string|null  $from  Y-m-d, for a custom range
     * @param  string|null  $to  Y-m-d (inclusive), for a custom range
     */
    public static function make(string $preset, ?string $from = null, ?string $to = null, ?CarbonImmutable $now = null): self
    {
        $now ??= CarbonImmutable::now();
        $tomorrow = $now->startOfDay()->addDay();

        return match ($preset) {
            'month' => new self($preset, $now->startOfMonth(), $tomorrow),
            'year' => new self($preset, $now->startOfYear(), $tomorrow),
            'custom' => new self(
                $preset,
                CarbonImmutable::createFromFormat('!Y-m-d', (string) $from) ?: $now->startOfDay(),
                (CarbonImmutable::createFromFormat('!Y-m-d', (string) $to) ?: $now->startOfDay())->addDay(),
            ),
            default => new self('today', $now->startOfDay(), $tomorrow),
        };
    }

    public function days(): int
    {
        return max(1, (int) round($this->start->diffInDays($this->end, true)));
    }

    public function hourly(): bool
    {
        return $this->days() <= self::HOURLY_MAX_DAYS;
    }

    public function granularity(): string
    {
        return $this->hourly() ? 'hour' : 'day';
    }

    /** The bounds as stored in the `period` column of the granularity's tables. */
    public function from(): string
    {
        return $this->hourly() ? $this->start->toDateTimeString() : $this->start->toDateString();
    }

    public function until(): string
    {
        return $this->hourly() ? $this->end->toDateTimeString() : $this->end->toDateString();
    }

    /**
     * Every bucket in the range, keyed as `bucketKey()` keys a stored period.
     *
     * @return array<string, CarbonImmutable>
     */
    public function buckets(): array
    {
        $out = [];
        $step = $this->hourly() ? 'addHour' : 'addDay';

        for ($at = $this->start; $at < $this->end; $at = $at->{$step}()) {
            $out[$this->bucketKey($at->toDateTimeString())] = $at;
        }

        return $out;
    }

    /** A stored period value as a bucket key ("2026-12-10 13" or "2026-12-10"). */
    public function bucketKey(string $period): string
    {
        return mb_substr($period, 0, $this->hourly() ? 13 : 10);
    }

    /** @return array{preset: string, from: string, to: string, granularity: string, timezone: string} */
    public function toArray(): array
    {
        return [
            'preset' => $this->preset,
            'from' => $this->start->toDateString(),
            'to' => $this->end->subDay()->toDateString(),
            'granularity' => $this->granularity(),
            'timezone' => $this->start->getTimezone()->getName(),
        ];
    }
}

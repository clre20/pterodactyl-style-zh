<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Usage;

use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;

/**
 * Which recorded usage an administrator deletes: everything, one node (optionally with the
 * server rows recorded on it) or one server; over all time, before a day or a span of days;
 * hourly detail, daily summaries or both. Days are in the panel timezone.
 *
 * Node rows are totals over the node's servers, so deleting one server leaves its node's rows alone.
 */
final readonly class UsagePurge
{
    /**
     * @param  'all'|'node'|'server'  $scope
     * @param  CarbonImmutable|null  $from  the first day to delete (inclusive); null for no lower bound
     * @param  CarbonImmutable|null  $until  the day after the last one to delete (exclusive); null for no upper bound
     */
    public function __construct(
        public string $scope,
        public ?int $id,
        public bool $includeServers,
        public ?CarbonImmutable $from,
        public ?CarbonImmutable $until,
        public bool $hourly,
        public bool $daily,
    ) {}

    /**
     * The tables this deletion touches, each with the constraint that selects its rows.
     *
     * @return array<string, callable(Builder): void>
     */
    public function tables(): array
    {
        $tables = [];

        foreach ([[$this->hourly, UsageStore::SERVER_HOURLY, UsageStore::NODE_HOURLY, 'Y-m-d H:i:s'], [$this->daily, UsageStore::SERVER_DAILY, UsageStore::NODE_DAILY, 'Y-m-d']] as [$enabled, $servers, $nodes, $format]) {
            if (! $enabled) {
                continue;
            }

            $period = function (Builder $query) use ($format): void {
                if ($this->from !== null) {
                    $query->where('period', '>=', $this->from->format($format));
                }

                if ($this->until !== null) {
                    $query->where('period', '<', $this->until->format($format));
                }
            };

            if ($this->scope !== 'server') {
                $tables[$nodes] = function (Builder $query) use ($period): void {
                    if ($this->scope === 'node') {
                        $query->where('node_id', $this->id);
                    }

                    $period($query);
                };
            }

            if ($this->scope === 'all' || $this->scope === 'server' || $this->includeServers) {
                $tables[$servers] = function (Builder $query) use ($period): void {
                    if ($this->scope === 'server') {
                        $query->where('server_id', $this->id);
                    } elseif ($this->scope === 'node') {
                        $query->where('node_id', $this->id);
                    }

                    $period($query);
                };
            }
        }

        return $tables;
    }

    /**
     * Whether a buffered hour (Y-m-d H:i:s) falls inside the deleted span of hourly detail.
     */
    public function coversHour(string $hour): bool
    {
        if (! $this->hourly) {
            return false;
        }

        $start = CarbonImmutable::createFromFormat('Y-m-d H:i:s', $hour);
        if (! $start) {
            return false;
        }

        return ($this->from === null || $start->greaterThanOrEqualTo($this->from))
            && ($this->until === null || $start->lessThan($this->until));
    }

    /**
     * Whether a buffered server accumulator (with its node id) is one this deletion removes.
     */
    public function coversServer(int $serverId, ?int $nodeId): bool
    {
        return match ($this->scope) {
            'all' => true,
            'server' => $serverId === $this->id,
            'node' => $this->includeServers && $nodeId === $this->id,
        };
    }

    public function coversNode(int $nodeId): bool
    {
        return match ($this->scope) {
            'all' => true,
            'server' => false,
            'node' => $nodeId === $this->id,
        };
    }

    /**
     * A summary for the activity log.
     *
     * @return array<string, bool|int|string|null>
     */
    public function describe(): array
    {
        return [
            'scope' => $this->scope,
            'id' => $this->id,
            'include_servers' => $this->scope === 'node' ? $this->includeServers : null,
            'from' => $this->from?->toDateString(),
            // Exclusive: the first day kept after the deleted span.
            'before' => $this->until?->toDateString(),
            'granularity' => $this->hourly && $this->daily ? 'both' : ($this->hourly ? 'hourly' : 'daily'),
        ];
    }
}

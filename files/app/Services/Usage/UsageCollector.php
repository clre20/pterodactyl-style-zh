<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Usage;

use Carbon\CarbonImmutable;
use Illuminate\Contracts\Cache\Repository as CacheRepository;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Data\ServerState;
use Pterodactyl\Models\Node;
use Pterodactyl\Services\Daemon\NodeClient;
use Pterodactyl\Services\Nodes\HostStatsStore;
use Pterodactyl\Support\Scalar;
use Throwable;

/**
 * Takes one usage sample a minute: a single `GET /api/servers` per node, added to the
 * current hour's accumulators in the cache. Every five minutes (and whenever an hour
 * has ended) the buffered hours are written to the hourly tables.
 *
 * Wings reports network counters as totals since the container started, so the
 * collector keeps the last reading per server and stores the difference; a reading
 * lower than the last one means the container restarted, and counts from zero.
 *
 * A node whose host stats agent sent a fresh reading with a CPU temperature also gets a
 * temperature sample for the minute (a cache read, no request to the node).
 *
 * @phpstan-import-type Accumulator from UsageStore
 * @phpstan-import-type HourBuffer from UsageStore
 */
final readonly class UsageCollector
{
    public const string BUFFER_KEY = 'usage:buffer';

    private const string NETWORK_KEY = 'usage:network:';

    private const string BACKOFF_KEY = 'usage:node-down:';

    private const int FLUSH_MINUTES = 5;

    /** A server first seen within this uptime (ms) started during the last minute: count its counters whole. */
    private const int FRESH_UPTIME_MS = 90_000;

    public function __construct(private UsageStore $store, private CacheRepository $cache, private HostStatsStore $hostStats) {}

    /**
     * @return array{nodes: int, failed: int, servers: int, flushed: bool}
     */
    public function collect(?CarbonImmutable $now = null): array
    {
        $now ??= CarbonImmutable::now();
        $hour = $now->startOfHour()->toDateTimeString();

        $hours = $this->buffered();
        $hours[$hour] ??= $this->store->load($hour);

        $reports = [];
        $failed = 0;
        $nodes = Node::query()->where('maintenance_mode', false)->orderBy('id')->get();
        foreach ($nodes as $node) {
            if ($this->cache->has(self::BACKOFF_KEY.$node->id)) {
                continue;
            }

            try {
                $reports[$node->id] = [$node, NodeClient::forNode($node)->servers(max(1, config()->integer('usage.timeout', 5)))];
            } catch (Throwable $exception) {
                $failed++;
                $this->cache->put(self::BACKOFF_KEY.$node->id, true, now()->addMinutes(max(1, config()->integer('usage.backoff', 3))));
                Log::debug('[usage] Node did not report its servers.', ['node' => $node->id, 'exception' => $exception->getMessage()]);
            }
        }

        $servers = $this->record($hours[$hour], $reports);

        $flush = $now->minute % self::FLUSH_MINUTES === 0 || count($hours) > 1;
        if ($flush) {
            $this->store->write($hours);
            $hours = [$hour => $hours[$hour]];
        }

        // Two hours: long enough to survive a missed flush, short enough to never be stale.
        $this->cache->put(self::BUFFER_KEY, ['hours' => $hours], now()->addHours(2));

        return ['nodes' => count($reports), 'failed' => $failed, 'servers' => $servers, 'flushed' => $flush];
    }

    /**
     * Writes everything still buffered, such as before a deploy.
     */
    public function flush(): void
    {
        $hours = $this->buffered();
        if ($hours !== []) {
            $this->store->write($hours);
        }
    }

    /**
     * Drops what an administrator deleted from the buffered hours, so the next flush does not
     * write the deleted minutes back. Best effort: a collection running at the same moment
     * still holds its own copy and may write its hour again, and minutes sampled after the
     * deletion are new data. Neither leaves the buffer inconsistent: an hour is replaced whole.
     * Returns the number of accumulators removed.
     */
    public function forget(UsagePurge $purge): int
    {
        $hours = $this->buffered();
        $removed = 0;

        foreach ($hours as $hour => $buffer) {
            if (! $purge->coversHour((string) $hour)) {
                continue;
            }

            foreach ($buffer['servers'] as $id => $acc) {
                $node = $acc['meta']['node_id'] ?? null;
                if ($purge->coversServer($id, is_numeric($node) ? (int) $node : null)) {
                    unset($hours[$hour]['servers'][$id]);
                    $removed++;
                }
            }

            foreach (array_keys($buffer['nodes']) as $id) {
                if ($purge->coversNode($id)) {
                    unset($hours[$hour]['nodes'][$id]);
                    $removed++;
                }
            }
        }

        if ($removed > 0) {
            $this->cache->put(self::BUFFER_KEY, ['hours' => $hours], now()->addHours(2));
        }

        return $removed;
    }

    /**
     * The server UUID of one `GET /api/servers` entry, if it reported one.
     *
     * @param  array<string, mixed>  $entry
     */
    private static function entryUuid(array $entry): ?string
    {
        $configuration = $entry['configuration'] ?? null;
        $uuid = is_array($configuration) ? ($configuration['uuid'] ?? null) : null;

        return is_string($uuid) ? $uuid : null;
    }

    /**
     * The hours buffered in the cache.
     *
     * @return array<string, HourBuffer>
     */
    private function buffered(): array
    {
        /** @var array{hours?: array<string, HourBuffer>} $buffer */
        $buffer = $this->cache->get(self::BUFFER_KEY, []);

        return UsageStore::withDefaults($buffer['hours'] ?? []);
    }

    /**
     * Adds one minute of readings to the hour. Returns the number of servers sampled.
     *
     * @param  HourBuffer  $hour
     * @param  array<int, array{0: Node, 1: list<array<string, mixed>>}>  $reports
     */
    private function record(array &$hour, array $reports): int
    {
        $uuids = [];
        foreach ($reports as [, $entries]) {
            foreach ($entries as $entry) {
                $uuid = self::entryUuid($entry);
                if (is_string($uuid) && $uuid !== '') {
                    $uuids[] = $uuid;
                }
            }
        }

        $known = [];
        foreach (array_chunk(array_values(array_unique($uuids)), 1000) as $chunk) {
            foreach (DB::table('servers')->whereIn('uuid', $chunk)->get(['id', 'uuid', 'name', 'node_id', 'owner_id']) as $server) {
                $known[Scalar::string($server->uuid)] = $server;
            }
        }

        $hosts = $this->hostStats->freshMany(array_keys($reports));
        $counters = $uuids === [] ? [] : $this->cache->many(array_map(fn (string $uuid): string => self::NETWORK_KEY.$uuid, $uuids));
        $nextCounters = [];
        $sampled = 0;

        foreach ($reports as $nodeId => [$node, $entries]) {
            $total = ['cpu' => 0.0, 'mem' => 0, 'disk' => 0, 'rx' => 0, 'tx' => 0];

            foreach ($entries as $entry) {
                $uuid = self::entryUuid($entry);
                if (! is_string($uuid) || $uuid === '') {
                    continue;
                }

                /** @var DaemonStats $entry */
                $state = ServerState::fromDaemon($entry);
                $online = $state->state !== 'offline';
                $cpu = $online ? max(0.0, (float) $state->cpuAbsolute) : 0.0;
                $mem = $online ? max(0, $state->memoryBytes) : 0;
                $disk = max(0, $state->diskBytes);

                $last = $counters[self::NETWORK_KEY.$uuid] ?? null;
                $rx = $this->delta($state->networkRxBytes, is_array($last) ? ($last[0] ?? null) : null, $online, $state->uptime);
                $tx = $this->delta($state->networkTxBytes, is_array($last) ? ($last[1] ?? null) : null, $online, $state->uptime);
                $nextCounters[self::NETWORK_KEY.$uuid] = [max(0, $state->networkRxBytes), max(0, $state->networkTxBytes)];

                $total['cpu'] += $cpu;
                $total['mem'] += $mem;
                $total['disk'] += $disk;
                $total['rx'] += $rx;
                $total['tx'] += $tx;

                $server = $known[$uuid] ?? null;
                if ($server === null) {
                    continue;
                }

                $sampled++;
                $id = Scalar::int($server->id);
                $acc = $hour['servers'][$id] ?? UsageStore::emptyAccumulator([]);
                $acc['meta'] = [
                    'uuid' => Scalar::string($server->uuid),
                    'name' => Scalar::string($server->name),
                    'node_id' => Scalar::int($server->node_id),
                    'owner_id' => Scalar::nullableInt($server->owner_id),
                ];
                $hour['servers'][$id] = $this->add($acc, $online, $cpu, $mem, $disk, $rx, $tx);
            }

            $acc = $hour['nodes'][$nodeId] ?? UsageStore::emptyAccumulator([]);
            $acc['meta'] = ['name' => (string) $node->name];
            $acc = $this->add($acc, true, $total['cpu'], $total['mem'], $total['disk'], $total['rx'], $total['tx']);

            $temperature = $hosts[$nodeId]['temperature'] ?? null;
            if ($temperature !== null) {
                $acc['temp_samples']++;
                $acc['temp_sum'] += $temperature;
                $acc['temp_max'] = UsageStore::maxTemperature($acc['temp_max'], $temperature);
            }

            $hour['nodes'][$nodeId] = $acc;
        }

        if ($nextCounters !== []) {
            $this->cache->putMany($nextCounters, now()->addHour());
        }

        return $sampled;
    }

    /**
     * @param  Accumulator  $acc
     * @return Accumulator
     */
    private function add(array $acc, bool $online, float $cpu, int $mem, int $disk, int $rx, int $tx): array
    {
        if ($online) {
            $acc['samples']++;
            $acc['cpu_sum'] += $cpu;
            $acc['cpu_max'] = max($acc['cpu_max'], $cpu);
            $acc['mem_sum'] += $mem;
            $acc['mem_max'] = max($acc['mem_max'], $mem);
        }

        $acc['disk_last'] = $disk;
        $acc['disk_max'] = max($acc['disk_max'], $disk);
        $acc['rx'] += $rx;
        $acc['tx'] += $tx;

        return $acc;
    }

    /**
     * Bytes moved since the previous reading of a cumulative counter.
     */
    private function delta(int $current, mixed $last, bool $online, int $uptime): int
    {
        $current = max(0, $current);

        if (! is_int($last)) {
            // No previous reading: only a container that just started can be counted whole.
            return $online && $uptime > 0 && $uptime <= self::FRESH_UPTIME_MS ? $current : 0;
        }

        return $current >= $last ? $current - $last : $current;
    }
}

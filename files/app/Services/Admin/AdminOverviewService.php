<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Admin;

use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Location;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Support\Scalar;
use stdClass;
use Throwable;

/**
 * The admin overview: resource counts and a live snapshot of every node. Allocated
 * resources come from one grouped query; live usage is the sum of the servers' stats
 * that Wings reports in a single GET /api/servers per node, fetched concurrently with
 * short timeouts. The whole snapshot is cached briefly so the page can poll it.
 */
final class AdminOverviewService
{
    public const string CACHE_KEY = 'admin:overview:snapshot';

    public const int CACHE_SECONDS = 30;

    private const string LOCK_KEY = 'admin:overview:snapshot:lock';

    /** Longer than a full rebuild can take: ten pooled batches of TIMEOUT seconds. */
    private const int LOCK_SECONDS = 60;

    private const int LOCK_WAIT_SECONDS = 45;

    /** Nodes beyond this are listed without a live snapshot. */
    private const int MAX_LIVE_NODES = 100;

    private const int TIMEOUT = 4;

    private const int CONNECT_TIMEOUT = 2;

    /**
     * @return array<string, mixed>
     */
    public function snapshot(): array
    {
        if (Cache::has(self::CACHE_KEY)) {
            return $this->remember();
        }

        // Only one request rebuilds the snapshot; concurrent admin tabs wait for it
        // instead of all fanning out to every node at once.
        $lock = Cache::lock(self::LOCK_KEY, self::LOCK_SECONDS);

        try {
            $lock->block(self::LOCK_WAIT_SECONDS);
        } catch (LockTimeoutException) {
            return $this->remember();
        }

        try {
            return $this->remember();
        } finally {
            $lock->release();
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function remember(): array
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_SECONDS, fn (): array => $this->build());
    }

    /**
     * @return array<string, mixed>
     */
    private function build(): array
    {
        $nodes = Node::query()
            ->orderBy('name')
            ->limit(500)
            ->get();

        $allocated = Server::query()->toBase()
            ->selectRaw('node_id, COUNT(*) AS servers, COALESCE(SUM(memory), 0) AS memory, COALESCE(SUM(disk), 0) AS disk, COALESCE(SUM(cpu), 0) AS cpu, COALESCE(SUM(CASE WHEN cpu = 0 THEN 1 ELSE 0 END), 0) AS unlimited_cpu')
            ->groupBy('node_id')
            ->get()
            ->keyBy('node_id');

        $live = $this->liveUsage($nodes->take(self::MAX_LIVE_NODES)->all());

        return [
            'counts' => [
                'servers' => Server::query()->count(),
                'suspended_servers' => Server::query()->where('status', Server::STATUS_SUSPENDED)->count(),
                'nodes' => $nodes->count(),
                'locations' => Location::query()->count(),
                'users' => User::query()->count(),
                'admins' => User::query()->where('root_admin', true)->count(),
                'eggs' => Egg::query()->count(),
            ],
            'nodes' => $nodes->map(function (Node $node) use ($allocated, $live): array {
                $sums = $allocated->get($node->id);
                $sums = $sums instanceof stdClass ? $sums : new stdClass();
                $usage = $live[$node->id] ?? null;

                return [
                    'id' => $node->id,
                    'name' => $node->name,
                    'maintenance' => (bool) $node->maintenance_mode,
                    'online' => $usage !== null,
                    'servers' => Scalar::int($sums->servers ?? 0),
                    'running' => $usage['running'] ?? null,
                    'limits' => [
                        'memory' => (int) $node->memory,
                        'memory_overallocate' => (int) $node->memory_overallocate,
                        'disk' => (int) $node->disk,
                        'disk_overallocate' => (int) $node->disk_overallocate,
                    ],
                    'allocated' => [
                        'memory' => Scalar::int($sums->memory ?? 0),
                        'disk' => Scalar::int($sums->disk ?? 0),
                        'cpu' => Scalar::int($sums->cpu ?? 0),
                        'unlimited_cpu' => Scalar::int($sums->unlimited_cpu ?? 0),
                    ],
                    'usage' => $usage === null ? null : [
                        'cpu' => round($usage['cpu'], 1),
                        'memory_bytes' => $usage['memory'],
                        'disk_bytes' => $usage['disk'],
                    ],
                ];
            })->values()->all(),
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * One concurrent request per node to Wings for the stats of all of its servers.
     *
     * @param  list<Node>|array<int, Node>  $nodes
     * @return array<int, array{cpu: float, memory: int, disk: int, running: int}>
     */
    private function liveUsage(array $nodes): array
    {
        if ($nodes === []) {
            return [];
        }

        try {
            $responses = Http::pool(function (Pool $pool) use ($nodes): array {
                $requests = [];
                foreach ($nodes as $node) {
                    $requests[] = $pool->as((string) $node->id)
                        ->baseUrl($node->getConnectionAddress())
                        ->withToken($node->getDecryptedKey())
                        ->acceptJson()
                        ->timeout(self::TIMEOUT)
                        ->connectTimeout(self::CONNECT_TIMEOUT)
                        ->withOptions(['verify' => App::isProduction()])
                        ->get('/api/servers');
                }

                return $requests;
            }, 10);
        } catch (Throwable) {
            return [];
        }

        $usage = [];
        foreach ($responses as $id => $response) {
            if (! $response instanceof Response || ! $response->successful()) {
                continue;
            }

            $servers = $response->json();
            if (! is_array($servers) || ! array_is_list($servers)) {
                continue;
            }

            $totals = ['cpu' => 0.0, 'memory' => 0, 'disk' => 0, 'running' => 0];
            foreach ($servers as $server) {
                $stats = is_array($server) && is_array($server['utilization'] ?? null) ? $server['utilization'] : [];
                $totals['cpu'] += is_numeric($stats['cpu_absolute'] ?? null) ? (float) $stats['cpu_absolute'] : 0.0;
                $totals['memory'] += is_numeric($stats['memory_bytes'] ?? null) ? (int) $stats['memory_bytes'] : 0;
                $totals['disk'] += is_numeric($stats['disk_bytes'] ?? null) ? (int) $stats['disk_bytes'] : 0;
                $state = is_array($server) ? ($server['state'] ?? $stats['state'] ?? null) : null;
                if ($state === 'running' || $state === 'starting') {
                    $totals['running']++;
                }
            }

            $usage[(int) $id] = $totals;
        }

        return $usage;
    }
}

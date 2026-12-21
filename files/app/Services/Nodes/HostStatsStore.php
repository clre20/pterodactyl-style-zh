<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Nodes;

use Carbon\CarbonImmutable;
use Illuminate\Contracts\Cache\Repository as CacheRepository;
use Pterodactyl\Models\Node;
use Pterodactyl\Support\Scalar;
use Throwable;

/**
 * The latest host reading of each node, pushed every ten seconds by the host stats agent
 * that runs beside Wings (POST /api/remote/host-stats). Only the cache holds it: a reading
 * is a live value, and the per-minute usage collector keeps the history it needs.
 *
 * @phpstan-type HostStats array{cpu: array{model: string|null, average: float, cores: list<float>}, memory: array{used_bytes: int, total_bytes: int}, disk: array{used_bytes: int, total_bytes: int}, temperature: float|null, load: list<float>, uptime: int, received_at: string}
 */
final readonly class HostStatsStore
{
    public const string KEY = 'node:host-stats:';

    /** How long a reading is kept at all. */
    public const int TTL_SECONDS = 90;

    /** A reading older than this means the agent (or the node) is offline. */
    public const int FRESH_SECONDS = 60;

    public const int MAX_CORES = 1024;

    /** CPU model names are short; the agent trims them to 120 characters. */
    public const int MAX_MODEL_LENGTH = 160;

    public function __construct(private CacheRepository $cache) {}

    /**
     * Stores a validated agent payload as the node's latest reading.
     *
     * @param  array<array-key, mixed>  $payload
     * @return HostStats
     */
    public function put(Node $node, array $payload): array
    {
        $temperature = is_array($payload['temperature'] ?? null) ? ($payload['temperature']['cpu'] ?? null) : null;
        $host = self::normalize([...$payload, 'temperature' => $temperature], CarbonImmutable::now()->toIso8601String());

        $this->cache->put(self::KEY.$node->id, $host, self::TTL_SECONDS);

        return $host;
    }

    /**
     * The node's reading if one was received within the last minute.
     *
     * @return HostStats|null
     */
    public function fresh(int $nodeId): ?array
    {
        return $this->freshMany([$nodeId])[$nodeId] ?? null;
    }

    /**
     * The fresh readings of several nodes in one cache round trip, keyed by node id.
     * Nodes without a fresh reading are left out.
     *
     * @param  array<array-key, int>  $nodeIds
     * @return array<int, HostStats>
     */
    public function freshMany(array $nodeIds): array
    {
        if ($nodeIds === []) {
            return [];
        }

        $keys = [];
        foreach ($nodeIds as $id) {
            $keys[self::KEY.$id] = $id;
        }

        $cutoff = CarbonImmutable::now()->subSeconds(self::FRESH_SECONDS);
        $readings = [];
        foreach ($this->cache->many(array_keys($keys)) as $key => $value) {
            if (! is_array($value) || ! is_string($value['received_at'] ?? null)) {
                continue;
            }

            try {
                $received = CarbonImmutable::parse($value['received_at']);
            } catch (Throwable) {
                continue;
            }

            if ($received->lessThan($cutoff)) {
                continue;
            }

            $readings[$keys[$key]] = self::normalize($value, $value['received_at']);
        }

        return $readings;
    }

    /**
     * The host object the admin API returns. Input is validated (or written by `put`),
     * so this only narrows the types.
     *
     * @param  array<array-key, mixed>  $value
     * @return HostStats
     */
    private static function normalize(array $value, string $receivedAt): array
    {
        $cpu = is_array($value['cpu'] ?? null) ? $value['cpu'] : [];
        $cores = is_array($cpu['cores'] ?? null) ? array_slice(array_values($cpu['cores']), 0, self::MAX_CORES) : [];
        $load = is_array($value['load'] ?? null) ? array_slice(array_values($value['load']), 0, 3) : [];
        $temperature = $value['temperature'] ?? null;
        // Agents before the CPU model was added do not send it.
        // Control and bidi characters are dropped so the name cannot reorder or hide the text around it.
        $model = is_string($cpu['model'] ?? null) ? (preg_replace('/\p{C}+/u', ' ', $cpu['model']) ?? '') : '';
        $model = mb_trim(mb_substr($model, 0, self::MAX_MODEL_LENGTH));

        return [
            'cpu' => [
                'model' => $model === '' ? null : $model,
                'average' => round(Scalar::float($cpu['average'] ?? 0), 2),
                'cores' => array_map(fn (mixed $core): float => round(Scalar::float($core), 2), $cores),
            ],
            'memory' => self::bytes($value['memory'] ?? null),
            'disk' => self::bytes($value['disk'] ?? null),
            'temperature' => is_numeric($temperature) ? round((float) $temperature, 1) : null,
            'load' => array_map(fn (mixed $load): float => round(Scalar::float($load), 2), $load),
            'uptime' => max(0, Scalar::int($value['uptime'] ?? 0)),
            'received_at' => $receivedAt,
        ];
    }

    /**
     * @return array{used_bytes: int, total_bytes: int}
     */
    private static function bytes(mixed $value): array
    {
        $value = is_array($value) ? $value : [];

        return [
            'used_bytes' => max(0, Scalar::int($value['used_bytes'] ?? 0)),
            'total_bytes' => max(0, Scalar::int($value['total_bytes'] ?? 0)),
        ];
    }
}

<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Usage;

use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Support\Scalar;
use stdClass;

/**
 * Reads and writes the usage tables. Accumulators are the in-cache form of one
 * subject's hour: sums over the sampled minutes, so further minutes can be added.
 * Only node rows have temperature columns: the host stats agent reads the node's CPU
 * temperature, and the `temp_*` fields of server accumulators stay empty.
 *
 * @phpstan-type Accumulator array{meta: array<string, int|string|null>, samples: int, cpu_sum: float, cpu_max: float, mem_sum: int, mem_max: int, disk_last: int, disk_max: int, rx: int, tx: int, temp_samples: int, temp_sum: float, temp_max: float|null}
 * @phpstan-type HourBuffer array{servers: array<int, Accumulator>, nodes: array<int, Accumulator>}
 */
final class UsageStore
{
    public const string SERVER_HOURLY = 'usage_server_hourly';

    public const string SERVER_DAILY = 'usage_server_daily';

    public const string NODE_HOURLY = 'usage_node_hourly';

    public const string NODE_DAILY = 'usage_node_daily';

    private const int CHUNK = 500;

    /** Rows deleted per statement by prune() and purge(). */
    private const int DELETE_CHUNK = 5000;

    private const array METRICS = ['samples', 'cpu_avg', 'cpu_max', 'memory_avg', 'memory_max', 'disk_last', 'disk_max', 'network_rx', 'network_tx', 'updated_at'];

    private const array TEMPERATURE = ['temperature_samples', 'temperature_avg', 'temperature_max'];

    /**
     * @param  array<string, int|string|null>  $meta
     * @return Accumulator
     */
    public static function emptyAccumulator(array $meta): array
    {
        return [
            'meta' => $meta,
            'samples' => 0,
            'cpu_sum' => 0.0,
            'cpu_max' => 0.0,
            'mem_sum' => 0,
            'mem_max' => 0,
            'disk_last' => 0,
            'disk_max' => 0,
            'rx' => 0,
            'tx' => 0,
            'temp_samples' => 0,
            'temp_sum' => 0.0,
            'temp_max' => null,
        ];
    }

    /**
     * The higher of two temperature peaks, either of which may be missing.
     */
    public static function maxTemperature(?float $a, ?float $b): ?float
    {
        return $a === null ? $b : ($b === null ? $a : max($a, $b));
    }

    /**
     * Buffered hours with every accumulator field present, for a buffer cached by an
     * older release whose accumulators had fewer fields.
     *
     * @param  array<string, HourBuffer>  $hours
     * @return array<string, HourBuffer>
     */
    public static function withDefaults(array $hours): array
    {
        $empty = self::emptyAccumulator([]);
        foreach ($hours as $hour => $buffer) {
            foreach (['servers', 'nodes'] as $type) {
                foreach ($buffer[$type] as $id => $acc) {
                    $hours[$hour][$type][$id] = $acc + $empty;
                }
            }
        }

        return $hours;
    }

    /**
     * The rows already written for an hour, as accumulators. Normally empty; it keeps an
     * hour whole when the cache lost its buffer part way through.
     *
     * @return HourBuffer
     */
    public function load(string $hour): array
    {
        $buffer = ['servers' => [], 'nodes' => []];

        foreach (DB::table(self::SERVER_HOURLY)->where('period', $hour)->get() as $row) {
            $buffer['servers'][Scalar::int($row->server_id)] = $this->toAccumulator($row, [
                'uuid' => Scalar::string($row->server_uuid),
                'name' => Scalar::string($row->server_name),
                'node_id' => Scalar::int($row->node_id),
                'owner_id' => Scalar::nullableInt($row->owner_id),
            ]);
        }

        foreach (DB::table(self::NODE_HOURLY)->where('period', $hour)->get() as $row) {
            $buffer['nodes'][Scalar::int($row->node_id)] = $this->toAccumulator($row, ['name' => Scalar::string($row->node_name)]);
        }

        return $buffer;
    }

    /**
     * Writes buffered hours as hourly rows, replacing what earlier flushes wrote for them.
     *
     * @param  array<string, HourBuffer>  $hours
     */
    public function write(array $hours): void
    {
        $now = CarbonImmutable::now()->toDateTimeString();
        $servers = [];
        $nodes = [];

        foreach ($hours as $hour => $buffer) {
            foreach ($buffer['servers'] as $id => $acc) {
                $servers[] = [
                    'server_id' => $id,
                    'server_uuid' => (string) $acc['meta']['uuid'],
                    'server_name' => mb_substr((string) $acc['meta']['name'], 0, 191),
                    'node_id' => (int) $acc['meta']['node_id'],
                    'owner_id' => $acc['meta']['owner_id'],
                    'period' => $hour,
                    ...$this->metrics($acc, $now),
                ];
            }

            foreach ($buffer['nodes'] as $id => $acc) {
                $nodes[] = [
                    'node_id' => $id,
                    'node_name' => mb_substr((string) $acc['meta']['name'], 0, 191),
                    'period' => $hour,
                    ...$this->metrics($acc, $now),
                    ...$this->temperature($acc),
                ];
            }
        }

        foreach (array_chunk($servers, self::CHUNK) as $chunk) {
            DB::table(self::SERVER_HOURLY)->upsert($chunk, ['server_id', 'period'], ['server_uuid', 'server_name', 'node_id', 'owner_id', ...self::METRICS]);
        }

        foreach (array_chunk($nodes, self::CHUNK) as $chunk) {
            DB::table(self::NODE_HOURLY)->upsert($chunk, ['node_id', 'period'], ['node_name', ...self::METRICS, ...self::TEMPERATURE]);
        }
    }

    /**
     * Builds (or rebuilds) the daily rows of one day from its hourly rows.
     * Returns the number of daily rows written.
     */
    public function rollup(CarbonImmutable $day): int
    {
        $from = $day->startOfDay();
        $to = $from->addDay();
        $now = CarbonImmutable::now()->toDateTimeString();
        $date = $from->toDateString();

        $servers = $this->aggregate(self::SERVER_HOURLY, 'server_id', $from, $to, fn (stdClass $row): array => [
            'server_uuid' => Scalar::string($row->server_uuid),
            'server_name' => Scalar::string($row->server_name),
            'node_id' => Scalar::int($row->node_id),
            'owner_id' => Scalar::nullableInt($row->owner_id),
        ]);
        $nodes = $this->aggregate(self::NODE_HOURLY, 'node_id', $from, $to, fn (stdClass $row): array => [
            'node_name' => Scalar::string($row->node_name),
        ]);

        $serverRows = [];
        foreach ($servers as $id => $acc) {
            $serverRows[] = ['server_id' => $id, ...$acc['meta'], 'period' => $date, ...$this->metrics($acc, $now)];
        }

        $nodeRows = [];
        foreach ($nodes as $id => $acc) {
            $nodeRows[] = ['node_id' => $id, ...$acc['meta'], 'period' => $date, ...$this->metrics($acc, $now), ...$this->temperature($acc)];
        }

        foreach (array_chunk($serverRows, self::CHUNK) as $chunk) {
            DB::table(self::SERVER_DAILY)->upsert($chunk, ['server_id', 'period'], ['server_uuid', 'server_name', 'node_id', 'owner_id', ...self::METRICS]);
        }

        foreach (array_chunk($nodeRows, self::CHUNK) as $chunk) {
            DB::table(self::NODE_DAILY)->upsert($chunk, ['node_id', 'period'], ['node_name', ...self::METRICS, ...self::TEMPERATURE]);
        }

        return count($serverRows) + count($nodeRows);
    }

    /**
     * Deletes hourly rows older than `$hourlyDays` days and daily rows older than `$dailyDays`
     * days (none when null: kept forever), in chunks. Returns the rows deleted per table.
     *
     * @return array<string, int>
     */
    public function prune(int $hourlyDays, ?int $dailyDays): array
    {
        $today = CarbonImmutable::now()->startOfDay();
        $hourlyCutoff = $today->subDays(max(1, $hourlyDays))->toDateTimeString();
        $deleted = [];

        foreach ([self::SERVER_HOURLY, self::NODE_HOURLY] as $table) {
            $deleted[$table] = $this->deleteRows($table, fn (Builder $query) => $query->where('period', '<', $hourlyCutoff));
        }

        if ($dailyDays !== null) {
            $dailyCutoff = $today->subDays(max(1, $dailyDays))->toDateString();
            foreach ([self::SERVER_DAILY, self::NODE_DAILY] as $table) {
                $deleted[$table] = $this->deleteRows($table, fn (Builder $query) => $query->where('period', '<', $dailyCutoff));
            }
        }

        return $deleted;
    }

    /**
     * The rows an administrator's deletion would remove, per table.
     *
     * @return array<string, int>
     */
    public function countPurge(UsagePurge $purge): array
    {
        $counts = [];
        foreach ($purge->tables() as $table => $constraint) {
            $query = DB::table($table);
            $constraint($query);
            $counts[$table] = $query->count();
        }

        return $counts;
    }

    /**
     * Deletes what an administrator chose, in chunks. Returns the rows deleted per table.
     *
     * @return array<string, int>
     */
    public function purge(UsagePurge $purge): array
    {
        $deleted = [];
        foreach ($purge->tables() as $table => $constraint) {
            $deleted[$table] = $this->deleteRows($table, $constraint);
        }

        return $deleted;
    }

    /**
     * Deletes the matching rows of a table a chunk at a time, so a large deletion never holds
     * a long lock on a table the collector writes to every five minutes.
     *
     * @param  callable(Builder): mixed  $constraint
     */
    private function deleteRows(string $table, callable $constraint): int
    {
        $deleted = 0;

        do {
            $query = DB::table($table)->select('id')->limit(self::DELETE_CHUNK);
            $constraint($query);
            $ids = $query->pluck('id')->all();

            if ($ids !== []) {
                $deleted += DB::table($table)->whereIn('id', $ids)->delete();
            }
        } while (count($ids) === self::DELETE_CHUNK);

        return $deleted;
    }

    /**
     * Combines hourly rows per subject. Rows are read in period order, so the last
     * row of a subject supplies its final disk reading and its latest snapshot.
     *
     * @param  callable(stdClass): array<string, int|string|null>  $meta
     * @return array<int, Accumulator>
     */
    private function aggregate(string $table, string $key, CarbonImmutable $from, CarbonImmutable $to, callable $meta): array
    {
        $out = [];

        $rows = DB::table($table)
            ->where('period', '>=', $from->toDateTimeString())
            ->where('period', '<', $to->toDateTimeString())
            ->orderBy($key)
            ->orderBy('period')
            ->lazy(2000);

        foreach ($rows as $row) {
            $id = Scalar::int($row->{$key});
            $acc = $out[$id] ?? self::emptyAccumulator([]);
            $current = $this->toAccumulator($row, $meta($row));

            $out[$id] = [
                'meta' => $current['meta'],
                'samples' => $acc['samples'] + $current['samples'],
                'cpu_sum' => $acc['cpu_sum'] + $current['cpu_sum'],
                'cpu_max' => max($acc['cpu_max'], $current['cpu_max']),
                'mem_sum' => $acc['mem_sum'] + $current['mem_sum'],
                'mem_max' => max($acc['mem_max'], $current['mem_max']),
                'disk_last' => $current['disk_last'],
                'disk_max' => max($acc['disk_max'], $current['disk_max']),
                'rx' => $acc['rx'] + $current['rx'],
                'tx' => $acc['tx'] + $current['tx'],
                'temp_samples' => $acc['temp_samples'] + $current['temp_samples'],
                'temp_sum' => $acc['temp_sum'] + $current['temp_sum'],
                'temp_max' => self::maxTemperature($acc['temp_max'], $current['temp_max']),
            ];
        }

        return $out;
    }

    /**
     * @param  array<string, int|string|null>  $meta
     * @return Accumulator
     */
    private function toAccumulator(stdClass $row, array $meta): array
    {
        $samples = Scalar::int($row->samples);
        // Server rows have no temperature columns.
        $tempSamples = Scalar::int($row->temperature_samples ?? 0);
        $tempMax = $row->temperature_max ?? null;

        return [
            'meta' => $meta,
            'samples' => $samples,
            'cpu_sum' => Scalar::float($row->cpu_avg) * $samples,
            'cpu_max' => Scalar::float($row->cpu_max),
            'mem_sum' => Scalar::int($row->memory_avg) * $samples,
            'mem_max' => Scalar::int($row->memory_max),
            'disk_last' => Scalar::int($row->disk_last),
            'disk_max' => Scalar::int($row->disk_max),
            'rx' => Scalar::int($row->network_rx),
            'tx' => Scalar::int($row->network_tx),
            'temp_samples' => $tempSamples,
            'temp_sum' => Scalar::float($row->temperature_avg ?? 0) * $tempSamples,
            'temp_max' => $tempMax === null ? null : Scalar::float($tempMax),
        ];
    }

    /**
     * @param  Accumulator  $acc
     * @return array<string, int|float|string>
     */
    private function metrics(array $acc, string $now): array
    {
        $samples = $acc['samples'];

        return [
            'samples' => $samples,
            'cpu_avg' => $samples > 0 ? round($acc['cpu_sum'] / $samples, 3) : 0.0,
            'cpu_max' => round($acc['cpu_max'], 3),
            'memory_avg' => $samples > 0 ? intdiv($acc['mem_sum'], $samples) : 0,
            'memory_max' => $acc['mem_max'],
            'disk_last' => $acc['disk_last'],
            'disk_max' => $acc['disk_max'],
            'network_rx' => $acc['rx'],
            'network_tx' => $acc['tx'],
            'updated_at' => $now,
        ];
    }

    /**
     * The temperature columns of a node row; null without a temperature reading.
     *
     * @param  Accumulator  $acc
     * @return array{temperature_samples: int, temperature_avg: float|null, temperature_max: float|null}
     */
    private function temperature(array $acc): array
    {
        $samples = $acc['temp_samples'];

        return [
            'temperature_samples' => $samples,
            'temperature_avg' => $samples > 0 ? round($acc['temp_sum'] / $samples, 2) : null,
            'temperature_max' => $samples > 0 && $acc['temp_max'] !== null ? round($acc['temp_max'], 2) : null,
        ];
    }
}

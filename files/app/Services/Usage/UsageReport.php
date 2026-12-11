<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Usage;

use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Support\Scalar;
use stdClass;

/**
 * Reads the usage tables for the admin API. Every query is bounded by the range
 * (an indexed `period` window) and, for rankings, by a row limit.
 *
 * @phpstan-type UsageFilter array{0: 'node'|'server', 1: int}
 * @phpstan-type UsagePoint array{period: string, samples: int|null, cpu_avg: float|null, cpu_max: float|null, memory_avg: int|null, memory_max: int|null, disk: int|null, disk_max: int|null, network_rx: int|null, network_tx: int|null}
 */
final class UsageReport
{
    public const array SORTS = [
        'name' => 'snapshot_name',
        'online_hours' => 'minutes',
        'cpu_avg' => 'avg_cpu',
        'cpu_max' => 'peak_cpu',
        'memory_avg' => 'avg_memory',
        'memory_max' => 'peak_memory',
        'disk_max' => 'peak_disk',
        'network_rx' => 'rx',
        'network_tx' => 'tx',
        'network_total' => 'total_network',
    ];

    public const int MAX_EXPORT_ROWS = 10000;

    /** Results of a subject search, such as the usage page's server picker. */
    public const int SEARCH_LIMIT = 20;

    /**
     * The usage over time of the whole panel (subject null), one node or one server.
     * Panel and node buckets are sums over servers; a missing bucket has null values.
     *
     * @param  'node'|'server'|null  $subject
     * @return list<UsagePoint>
     */
    public function series(UsageRange $range, ?string $subject = null, ?int $id = null): array
    {
        $query = $this->table($range, $subject === 'server' ? 'server' : 'node');
        if ($subject !== null && $id !== null) {
            $query->where($subject === 'server' ? 'server_id' : 'node_id', $id);
        }

        $rows = $query->groupBy('period')
            ->orderBy('period')
            ->selectRaw('period, SUM(samples) as samples, SUM(cpu_avg) as cpu_avg, SUM(cpu_max) as cpu_max, SUM(memory_avg) as memory_avg, SUM(memory_max) as memory_max, SUM(disk_last) as disk, SUM(disk_max) as disk_max, SUM(network_rx) as network_rx, SUM(network_tx) as network_tx')
            ->get();

        $byBucket = [];
        foreach ($rows as $row) {
            $byBucket[$range->bucketKey(Scalar::string($row->period))] = $row;
        }

        $points = [];
        foreach ($range->buckets() as $key => $at) {
            $row = $byBucket[$key] ?? null;
            $points[] = [
                'period' => $at->toIso8601String(),
                'samples' => $row === null ? null : Scalar::int($row->samples),
                'cpu_avg' => $row === null ? null : round(Scalar::float($row->cpu_avg), 2),
                'cpu_max' => $row === null ? null : round(Scalar::float($row->cpu_max), 2),
                'memory_avg' => $row === null ? null : Scalar::int($row->memory_avg),
                'memory_max' => $row === null ? null : Scalar::int($row->memory_max),
                'disk' => $row === null ? null : Scalar::int($row->disk),
                'disk_max' => $row === null ? null : Scalar::int($row->disk_max),
                'network_rx' => $row === null ? null : Scalar::int($row->network_rx),
                'network_tx' => $row === null ? null : Scalar::int($row->network_tx),
            ];
        }

        return $points;
    }

    /**
     * Totals over a series: averages weighted by the minutes sampled, peaks,
     * the latest disk reading and the bytes transferred.
     *
     * @param  list<UsagePoint>  $series
     * @return array{online_hours: float, cpu_avg: float, cpu_max: float, memory_avg: int, memory_max: int, disk: int, disk_max: int, network_rx: int, network_tx: int}
     */
    public function totals(array $series): array
    {
        $samples = 0;
        $cpu = 0.0;
        $memory = 0.0;
        $totals = ['online_hours' => 0.0, 'cpu_avg' => 0.0, 'cpu_max' => 0.0, 'memory_avg' => 0, 'memory_max' => 0, 'disk' => 0, 'disk_max' => 0, 'network_rx' => 0, 'network_tx' => 0];

        foreach ($series as $point) {
            if ($point['samples'] === null) {
                continue;
            }

            $samples += $point['samples'];
            $cpu += (float) $point['cpu_avg'] * $point['samples'];
            $memory += (float) $point['memory_avg'] * $point['samples'];
            $totals['cpu_max'] = max($totals['cpu_max'], (float) $point['cpu_max']);
            $totals['memory_max'] = max($totals['memory_max'], (int) $point['memory_max']);
            $totals['disk'] = (int) $point['disk'];
            $totals['disk_max'] = max($totals['disk_max'], (int) $point['disk_max']);
            $totals['network_rx'] += (int) $point['network_rx'];
            $totals['network_tx'] += (int) $point['network_tx'];
        }

        if ($samples > 0) {
            $totals['cpu_avg'] = round($cpu / $samples, 2);
            $totals['memory_avg'] = (int) round($memory / $samples);
        }

        $totals['online_hours'] = round($samples / 60, 1);

        return $totals;
    }

    /**
     * How many servers and nodes reported in the range, and the hours servers ran;
     * with a filter, only the servers on that node (or that server and the nodes it ran on).
     *
     * @param  UsageFilter|null  $filter
     * @return array{servers: int, nodes: int, server_hours: float}
     */
    public function counts(UsageRange $range, ?array $filter = null): array
    {
        $servers = $this->filtered($range, 'server', $filter)->selectRaw('COUNT(DISTINCT server_id) as total, SUM(samples) as minutes')->first();
        $nodes = $filter !== null && $filter[0] === 'server'
            ? $this->filtered($range, 'server', $filter)->selectRaw('COUNT(DISTINCT node_id) as total')->first()
            : $this->filtered($range, 'node', $filter)->selectRaw('COUNT(DISTINCT node_id) as total')->first();

        return [
            'servers' => Scalar::int($servers->total ?? 0),
            'nodes' => Scalar::int($nodes->total ?? 0),
            'server_hours' => round(Scalar::int($servers->minutes ?? 0) / 60, 1),
        ];
    }

    /**
     * Servers or nodes ranked by one measure over the range. Deleted subjects are
     * included under the name (and, for servers, node and owner) they last reported with.
     * A node filter keeps the servers on that node; a server filter keeps that server
     * (or, ranking nodes, the nodes it ran on).
     *
     * @param  'servers'|'nodes'  $type
     * @param  UsageFilter|null  $filter
     * @return list<array<string, mixed>>
     */
    public function ranking(UsageRange $range, string $type, string $sort = 'cpu_avg', string $direction = 'desc', int $limit = 50, ?array $filter = null): array
    {
        $servers = $type === 'servers';
        $key = $servers ? 'server_id' : 'node_id';
        $snapshot = $servers
            ? 'MAX(server_name) as snapshot_name, MAX(server_uuid) as snapshot_uuid, MAX(node_id) as snapshot_node, MAX(owner_id) as snapshot_owner'
            : 'MAX(node_name) as snapshot_name';

        $rows = $this->filtered($range, $servers ? 'server' : 'node', $filter)
            ->groupBy($key)
            ->selectRaw("$key as subject_id, $snapshot, SUM(samples) as minutes,
                COALESCE(SUM(cpu_avg * samples) / NULLIF(SUM(samples), 0), 0) as avg_cpu, MAX(cpu_max) as peak_cpu,
                COALESCE(SUM(memory_avg * samples) / NULLIF(SUM(samples), 0), 0) as avg_memory, MAX(memory_max) as peak_memory,
                MAX(disk_max) as peak_disk, SUM(network_rx) as rx, SUM(network_tx) as tx, SUM(network_rx + network_tx) as total_network")
            ->orderBy(self::SORTS[$sort] ?? 'avg_cpu', $direction === 'asc' ? 'asc' : 'desc')
            ->orderBy('subject_id')
            ->limit(max(1, min($limit, self::MAX_EXPORT_ROWS)))
            ->get();

        $ids = $rows->pluck('subject_id')->map(fn ($id): int => Scalar::int($id))->all();

        if (! $servers) {
            $live = DB::table('nodes')->whereIn('id', $ids)->pluck('name', 'id');
            $latest = $this->latestSnapshots($range, 'node', array_values(array_filter($ids, fn (int $id): bool => ! isset($live[$id]))));

            return array_values($rows->map(fn (stdClass $row): array => [
                'id' => Scalar::int($row->subject_id),
                'name' => Scalar::string($live[$row->subject_id] ?? ($latest[$row->subject_id] ?? $row)->snapshot_name),
                'deleted' => ! isset($live[$row->subject_id]),
                ...$this->measures($row),
            ])->all());
        }

        $live = DB::table('servers')->whereIn('id', $ids)->get(['id', 'name', 'uuid', 'node_id', 'owner_id'])->keyBy('id');
        $latest = $this->latestSnapshots($range, 'server', array_values(array_filter($ids, fn (int $id): bool => ! isset($live[$id]))));
        $nodeIds = $latest->pluck('snapshot_node')->merge($live->pluck('node_id'))->filter()->unique()->values()->all();
        $ownerIds = $latest->pluck('snapshot_owner')->merge($live->pluck('owner_id'))->filter()->unique()->values()->all();
        $nodes = DB::table('nodes')->whereIn('id', $nodeIds)->pluck('name', 'id');
        $owners = DB::table('users')->whereIn('id', $ownerIds)->pluck('username', 'id');

        return array_values($rows->map(function (stdClass $row) use ($live, $latest, $nodes, $owners): array {
            $server = $live[$row->subject_id] ?? null;
            $snapshot = $latest[$row->subject_id] ?? $row;
            $nodeId = Scalar::int($server->node_id ?? $snapshot->snapshot_node);
            $ownerId = $server->owner_id ?? $snapshot->snapshot_owner;

            return [
                'id' => Scalar::int($row->subject_id),
                'uuid' => Scalar::string($server->uuid ?? $snapshot->snapshot_uuid),
                'name' => Scalar::string($server->name ?? $snapshot->snapshot_name),
                'deleted' => $server === null,
                'node_id' => $nodeId,
                'node_name' => $nodes[$nodeId] ?? null,
                'owner_id' => Scalar::nullableInt($ownerId),
                'owner' => $ownerId === null ? null : ($owners[$ownerId] ?? null),
                ...$this->measures($row),
            ];
        })->all());
    }

    /**
     * The snapshot a subject last reported with, for one that may have been deleted.
     *
     * @param  'node'|'server'  $subject
     * @return array<string, mixed>|null
     */
    public function subject(string $subject, int $id): ?array
    {
        if ($subject === 'node') {
            $live = DB::table('nodes')->where('id', $id)->value('name');
            $name = $live ?? DB::table(UsageStore::NODE_DAILY)->where('node_id', $id)->orderByDesc('period')->value('node_name')
                ?? DB::table(UsageStore::NODE_HOURLY)->where('node_id', $id)->orderByDesc('period')->value('node_name');

            return $name === null ? null : ['id' => $id, 'name' => Scalar::string($name), 'deleted' => $live === null];
        }

        $live = DB::table('servers')->where('id', $id)->first(['name', 'uuid']);
        $row = $live ?? DB::table(UsageStore::SERVER_HOURLY)->where('server_id', $id)->orderByDesc('period')->first(['server_name as name', 'server_uuid as uuid'])
            ?? DB::table(UsageStore::SERVER_DAILY)->where('server_id', $id)->orderByDesc('period')->first(['server_name as name', 'server_uuid as uuid']);

        return $row === null ? null : ['id' => $id, 'name' => Scalar::string($row->name), 'uuid' => Scalar::string($row->uuid), 'deleted' => $live === null];
    }

    /**
     * Live and deleted servers (or nodes) whose name, uuid or id matches, for a picker.
     * Live subjects come first; deleted ones are found in the usage snapshots.
     *
     * @param  'servers'|'nodes'  $type
     * @return list<array{id: int, name: string, deleted: bool, uuid?: string, node_id?: int|null, node_name?: string|null}>
     */
    public function search(string $type, string $search, int $limit = self::SEARCH_LIMIT): array
    {
        $servers = $type === 'servers';
        $limit = max(1, min($limit, self::SEARCH_LIMIT));
        $search = mb_trim($search);
        $escaped = addcslashes($search, '\\%_');
        $id = $search !== '' && ctype_digit($search) && mb_strlen($search) <= 10 ? (int) $search : null;
        $key = $servers ? 'server_id' : 'node_id';

        $matching = function (Builder $query, string $name, ?string $uuid, string $idColumn) use ($search, $escaped, $id): Builder {
            if ($search === '') {
                return $query;
            }

            return $query->where(function (Builder $query) use ($name, $uuid, $idColumn, $escaped, $id): void {
                $query->where($name, 'like', "%$escaped%");
                if ($uuid !== null) {
                    $query->orWhere($uuid, 'like', "$escaped%");
                }
                if ($id !== null) {
                    $query->orWhere($idColumn, $id);
                }
            });
        };

        $live = $matching(DB::table($servers ? 'servers' : 'nodes'), 'name', $servers ? 'uuid' : null, 'id')
            ->orderBy('name')
            ->orderBy('id')
            ->limit($limit)
            ->get($servers ? ['id', 'name', 'uuid', 'node_id'] : ['id', 'name']);

        /** @var Collection<int, stdClass> $deleted */
        $deleted = new Collection();
        // Each table is searched within a window on its indexed period: the daily rows the panel keeps,
        // then the last two days of hourly rows, for a subject deleted before its day was rolled up.
        $now = CarbonImmutable::now();
        $tables = [
            [$servers ? UsageStore::SERVER_DAILY : UsageStore::NODE_DAILY, $now->startOfDay()->subDays(max(1, config()->integer('usage.retention.daily_days', 730)))->toDateString()],
            [$servers ? UsageStore::SERVER_HOURLY : UsageStore::NODE_HOURLY, $now->startOfDay()->subDays(2)->toDateTimeString()],
        ];
        foreach ($tables as [$table, $since]) {
            // Without a search, deleted subjects are listed only when the live ones leave room.
            if ($deleted->count() >= $limit || ($search === '' && $live->count() >= $limit)) {
                break;
            }

            // Grouped by the indexed subject id, for ids no live row has; the newest ids first.
            $query = DB::table("$table as u")
                ->where('u.period', '>=', $since)
                ->whereNotExists(fn (Builder $query) => $query->selectRaw('1')->from($servers ? 'servers' : 'nodes', 'live')->whereColumn('live.id', "u.$key"))
                ->whereNotIn("u.$key", $deleted->keys()->all())
                ->groupBy("u.$key")
                ->orderByDesc("u.$key")
                ->limit($limit - $deleted->count())
                ->selectRaw($servers
                    ? "u.$key as id, MAX(u.server_name) as name, MAX(u.server_uuid) as uuid, MAX(u.node_id) as node_id"
                    : "u.$key as id, MAX(u.node_name) as name");

            foreach ($matching($query, $servers ? 'u.server_name' : 'u.node_name', $servers ? 'u.server_uuid' : null, "u.$key")->get() as $row) {
                $deleted->put(Scalar::int($row->id), $row);
            }
        }

        // Deleted subjects keep at least half of the results when there are that many.
        $live = $live->take(max(intdiv($limit, 2), $limit - $deleted->count()));
        $deleted = $deleted->take($limit - $live->count());

        if (! $servers) {
            $node = fn (stdClass $row, bool $deleted): array => ['id' => Scalar::int($row->id), 'name' => Scalar::string($row->name), 'deleted' => $deleted];

            return [
                ...array_values($live->map(fn (stdClass $row): array => $node($row, false))->all()),
                ...array_values($deleted->map(fn (stdClass $row): array => $node($row, true))->all()),
            ];
        }

        $nodeIds = $live->pluck('node_id')->merge($deleted->pluck('node_id'))->filter()->unique()->values()->all();
        $nodes = DB::table('nodes')->whereIn('id', $nodeIds)->pluck('name', 'id');
        $server = function (stdClass $row, bool $deleted) use ($nodes): array {
            $nodeId = Scalar::nullableInt($row->node_id);

            return [
                'id' => Scalar::int($row->id),
                'name' => Scalar::string($row->name),
                'deleted' => $deleted,
                'uuid' => Scalar::string($row->uuid),
                'node_id' => $nodeId,
                'node_name' => $nodeId !== null && isset($nodes[$nodeId]) ? Scalar::string($nodes[$nodeId]) : null,
            ];
        };

        return [
            ...array_values($live->map(fn (stdClass $row): array => $server($row, false))->all()),
            ...array_values($deleted->map(fn (stdClass $row): array => $server($row, true))->all()),
        ];
    }

    /** @return array<string, int|float> */
    private function measures(stdClass $row): array
    {
        return [
            'online_hours' => round(Scalar::int($row->minutes) / 60, 1),
            'cpu_avg' => round(Scalar::float($row->avg_cpu), 2),
            'cpu_max' => round(Scalar::float($row->peak_cpu), 2),
            'memory_avg' => (int) round(Scalar::float($row->avg_memory)),
            'memory_max' => Scalar::int($row->peak_memory),
            'disk_max' => Scalar::int($row->peak_disk),
            'network_rx' => Scalar::int($row->rx),
            'network_tx' => Scalar::int($row->tx),
        ];
    }

    /**
     * The snapshot columns of each subject's latest row in the range, keyed by subject id.
     * Used for deleted subjects, whose name may have changed during the range.
     *
     * @param  'node'|'server'  $subject
     * @param  list<int>  $ids
     * @return Collection<array-key, stdClass>
     */
    private function latestSnapshots(UsageRange $range, string $subject, array $ids): Collection
    {
        if ($ids === []) {
            return new Collection();
        }

        $key = $subject === 'server' ? 'server_id' : 'node_id';
        $columns = $subject === 'server'
            ? ['t.server_id as subject_id', 't.server_name as snapshot_name', 't.server_uuid as snapshot_uuid', 't.node_id as snapshot_node', 't.owner_id as snapshot_owner']
            : ['t.node_id as subject_id', 't.node_name as snapshot_name'];

        // (subject, period) is unique, so this is one row per subject.
        $periods = $this->table($range, $subject)
            ->whereIn($key, $ids)
            ->groupBy($key)
            ->selectRaw("$key as latest_id, MAX(period) as latest_period");

        return DB::table($this->tableName($range, $subject).' as t')
            ->joinSub($periods, 'latest', fn (JoinClause $join) => $join->on("t.$key", '=', 'latest.latest_id')->on('t.period', '=', 'latest.latest_period'))
            ->get($columns)
            ->keyBy('subject_id');
    }

    /**
     * The table limited to the range and, with a filter, to one node or server.
     * Both filters use indexed columns: (node_id, period) and (server_id, period).
     *
     * @param  'node'|'server'  $subject
     * @param  UsageFilter|null  $filter
     */
    private function filtered(UsageRange $range, string $subject, ?array $filter): Builder
    {
        $query = $this->table($range, $subject);
        if ($filter === null) {
            return $query;
        }

        [$by, $id] = $filter;
        if ($by === 'node') {
            return $query->where('node_id', $id);
        }

        if ($subject === 'server') {
            return $query->where('server_id', $id);
        }

        // The nodes the server ran on during the range.
        return $query->whereIn('node_id', $this->table($range, 'server')->where('server_id', $id)->select('node_id')->distinct());
    }

    /**
     * The table for the range's granularity, limited to the range.
     *
     * @param  'node'|'server'  $subject
     */
    private function table(UsageRange $range, string $subject): Builder
    {
        return DB::table($this->tableName($range, $subject))
            ->where('period', '>=', $range->from())
            ->where('period', '<', $range->until());
    }

    /**
     * @param  'node'|'server'  $subject
     */
    private function tableName(UsageRange $range, string $subject): string
    {
        return match ([$subject, $range->hourly()]) {
            ['server', true] => UsageStore::SERVER_HOURLY,
            ['server', false] => UsageStore::SERVER_DAILY,
            ['node', true] => UsageStore::NODE_HOURLY,
            default => UsageStore::NODE_DAILY,
        };
    }
}

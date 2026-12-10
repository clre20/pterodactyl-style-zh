<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Quotas;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\Setting;
use Pterodactyl\Models\User;
use Pterodactyl\Support\Scalar;
use stdClass;

/**
 * Resource quotas for self-service servers (pterodactyl-style-zh): an administrator gives each
 * user an allowance of servers, CPU, memory, disk, databases, backups and extra ports, plus the
 * nodes and eggs they may use, and the user creates, resizes and deletes their own servers
 * within it.
 *
 * Every server a user owns counts towards their quota, including ones an administrator made.
 * The global switch and the default quota live in the settings table under the same keys as
 * the 1.x theme; per-user overrides live in the glass_quotas table, where a null column means
 * "use the default".
 *
 * @phpstan-type QuotaLimits array{servers: int, cpu: int, memory: int, disk: int, databases: int, backups: int, allocations: int, nodes: list<int>, eggs: list<int>}
 * @phpstan-type QuotaOverrides array{servers: int|null, cpu: int|null, memory: int|null, disk: int|null, databases: int|null, backups: int|null, allocations: int|null, nodes: list<int>|null, eggs: list<int>|null}
 */
final class Quota
{
    /** Totals across all of a user's servers. CPU is in % of one core, memory and disk in MiB. */
    public const array RESOURCES = ['servers', 'cpu', 'memory', 'disk', 'databases', 'backups', 'allocations'];

    /** The resources of one server, as a user sets them. */
    public const array SERVER_RESOURCES = ['cpu', 'memory', 'disk', 'databases', 'backups', 'allocations'];

    /** Smallest server a user can create or resize to. */
    public const array MINIMUM = ['cpu' => 10, 'memory' => 128, 'disk' => 256];

    /** Largest value accepted for any total, to keep the numbers sane. */
    public const int MAXIMUM = 10000000;

    /** Largest database, backup or extra port limit of a single server. */
    public const int FEATURE_MAXIMUM = 1000;

    /** Upper bound on the nodes and eggs listed or stored, to keep every query bounded. */
    public const int LIST_LIMIT = 500;

    private const string ENABLED_KEY = 'settings::glass:quota_enabled';

    private const string DEFAULT_KEY = 'settings::glass:quota_default';

    private const string TABLE = 'glass_quotas';

    public static function enabled(): bool
    {
        try {
            return Setting::fetch(self::ENABLED_KEY) === '1';
        } catch (QueryException) {
            return false;
        }
    }

    public static function setEnabled(bool $enabled): void
    {
        Setting::put(self::ENABLED_KEY, $enabled ? '1' : '0');
    }

    /**
     * The quota of anyone without their own: nothing until an administrator sets it.
     *
     * @return QuotaLimits
     */
    public static function defaults(): array
    {
        $stored = null;

        try {
            $stored = json_decode((string) Setting::fetch(self::DEFAULT_KEY), true);
        } catch (QueryException) {
            // Settings table unreachable: fall back to an empty quota.
        }

        return self::normalise(is_array($stored) ? $stored : []);
    }

    /** @param array<string, mixed> $values */
    public static function setDefaults(array $values): void
    {
        Setting::put(self::DEFAULT_KEY, (string) json_encode(self::normalise($values)));
    }

    /**
     * The user's own overrides, exactly as stored: null for anything that follows the default.
     *
     * @return QuotaOverrides
     */
    public static function overrides(User $user): array
    {
        $row = self::table()->where('user_id', $user->id)->first() ?? new stdClass();

        return [
            'servers' => Scalar::nullableInt($row->servers ?? null),
            'cpu' => Scalar::nullableInt($row->cpu ?? null),
            'memory' => Scalar::nullableInt($row->memory ?? null),
            'disk' => Scalar::nullableInt($row->disk ?? null),
            'databases' => Scalar::nullableInt($row->databases ?? null),
            'backups' => Scalar::nullableInt($row->backups ?? null),
            'allocations' => Scalar::nullableInt($row->allocations ?? null),
            'nodes' => self::storedIds($row->nodes ?? null),
            'eggs' => self::storedIds($row->eggs ?? null),
        ];
    }

    /**
     * Store the user's overrides; pass null for anything that should follow the default.
     *
     * @param  array<string, mixed>  $values
     */
    public static function setOverrides(User $user, array $values): void
    {
        $row = [];
        foreach (self::RESOURCES as $key) {
            $row[$key] = isset($values[$key]) && $values[$key] !== '' ? self::clamp($values[$key]) : null;
        }

        foreach (['nodes', 'eggs'] as $key) {
            $row[$key] = isset($values[$key]) && is_array($values[$key]) ? json_encode(self::ids($values[$key])) : null;
        }

        DB::transaction(function () use ($user, $row): void {
            if (array_filter($row, fn ($value): bool => $value !== null) === []) {
                self::table()->where('user_id', $user->id)->delete();

                return;
            }

            $now = now();
            $exists = self::table()->where('user_id', $user->id)->lockForUpdate()->exists();
            if ($exists) {
                self::table()->where('user_id', $user->id)->update([...$row, 'updated_at' => $now]);
            } else {
                self::table()->insert([...$row, 'user_id' => $user->id, 'created_at' => $now, 'updated_at' => $now]);
            }
        });
    }

    /**
     * What the user may use in total: their overrides on top of the default quota.
     *
     * @return QuotaLimits
     */
    public static function limits(User $user): array
    {
        $defaults = self::defaults();
        $overrides = self::overrides($user);

        return [
            'servers' => $overrides['servers'] ?? $defaults['servers'],
            'cpu' => $overrides['cpu'] ?? $defaults['cpu'],
            'memory' => $overrides['memory'] ?? $defaults['memory'],
            'disk' => $overrides['disk'] ?? $defaults['disk'],
            'databases' => $overrides['databases'] ?? $defaults['databases'],
            'backups' => $overrides['backups'] ?? $defaults['backups'],
            'allocations' => $overrides['allocations'] ?? $defaults['allocations'],
            'nodes' => $overrides['nodes'] ?? $defaults['nodes'],
            'eggs' => $overrides['eggs'] ?? $defaults['eggs'],
        ];
    }

    /**
     * What the user's servers use now. Pass a server to leave it out, e.g. while resizing it.
     *
     * @return array<string, int>
     */
    public static function usage(User $user, ?Server $except = null): array
    {
        $row = Server::query()
            ->toBase()
            ->where('owner_id', $user->id)
            ->when($except !== null, fn (Builder $query) => $query->where('id', '!=', $except?->id))
            // Aliases are quoted: "databases" is a reserved word in MySQL.
            ->selectRaw('COUNT(*) as `servers`')
            ->selectRaw('COALESCE(SUM(cpu), 0) as `cpu`')
            ->selectRaw('COALESCE(SUM(memory), 0) as `memory`')
            ->selectRaw('COALESCE(SUM(disk), 0) as `disk`')
            ->selectRaw('COALESCE(SUM(database_limit), 0) as `databases`')
            ->selectRaw('COALESCE(SUM(backup_limit), 0) as `backups`')
            ->selectRaw('COALESCE(SUM(allocation_limit), 0) as `allocations`')
            ->first();

        $usage = [];
        foreach (self::RESOURCES as $key) {
            $usage[$key] = Scalar::int($row->{$key} ?? 0);
        }

        return $usage;
    }

    /**
     * Free memory and disk on each node in MiB, counting overallocation, in one query. Null
     * means the node does not limit that resource (overallocation set to -1).
     *
     * @param  iterable<Node>  $nodes
     * @return array<int, array{memory: int|null, disk: int|null}>
     */
    public static function nodesFree(iterable $nodes): array
    {
        $ids = [];
        foreach ($nodes as $node) {
            $ids[] = $node->id;
        }

        $used = $ids === [] ? collect() : Server::query()
            ->toBase()
            ->whereIn('node_id', $ids)
            ->groupBy('node_id')
            ->select('node_id')
            ->selectRaw('COALESCE(SUM(memory), 0) as memory, COALESCE(SUM(disk), 0) as disk')
            ->get()
            ->keyBy('node_id');

        $free = [];
        foreach ($nodes as $node) {
            $row = $used->get($node->id);
            $row = $row instanceof stdClass ? $row : new stdClass();
            $free[$node->id] = [
                'memory' => self::free((int) $node->memory, (int) $node->memory_overallocate, Scalar::int($row->memory ?? 0)),
                'disk' => self::free((int) $node->disk, (int) $node->disk_overallocate, Scalar::int($row->disk ?? 0)),
            ];
        }

        return $free;
    }

    /** @return array{memory: int|null, disk: int|null} */
    public static function nodeFree(Node $node): array
    {
        return self::nodesFree([$node])[$node->id];
    }

    /**
     * Nodes the user may create servers on, with the location and the egg tags they accept.
     *
     * @param  list<int>  $ids
     * @return Collection<int, Node>
     */
    public static function nodes(array $ids): Collection
    {
        return Node::query()->with(['location', 'eggTags'])
            ->whereIn('id', $ids === [] ? [0] : $ids)
            ->orderBy('name')
            ->limit(self::LIST_LIMIT)
            ->get();
    }

    /**
     * Eggs the user may create servers from, with their tags.
     *
     * @param  list<int>  $ids
     * @return Collection<int, Egg>
     */
    public static function eggs(array $ids): Collection
    {
        return Egg::query()->with('tags')
            ->whereIn('id', $ids === [] ? [0] : $ids)
            ->orderBy('name')
            ->limit(self::LIST_LIMIT)
            ->get();
    }

    /**
     * @param  array<array-key, mixed>  $values
     * @return QuotaLimits
     */
    private static function normalise(array $values): array
    {
        return [
            'servers' => self::clamp($values['servers'] ?? 0),
            'cpu' => self::clamp($values['cpu'] ?? 0),
            'memory' => self::clamp($values['memory'] ?? 0),
            'disk' => self::clamp($values['disk'] ?? 0),
            'databases' => self::clamp($values['databases'] ?? 0),
            'backups' => self::clamp($values['backups'] ?? 0),
            'allocations' => self::clamp($values['allocations'] ?? 0),
            'nodes' => self::ids(is_array($values['nodes'] ?? null) ? $values['nodes'] : []),
            'eggs' => self::ids(is_array($values['eggs'] ?? null) ? $values['eggs'] : []),
        ];
    }

    /**
     * A stored JSON list of ids, or null when the column follows the default.
     *
     * @return list<int>|null
     */
    private static function storedIds(mixed $value): ?array
    {
        $list = $value === null ? null : json_decode(Scalar::string($value), true);

        return is_array($list) ? self::ids($list) : null;
    }

    private static function free(int $total, int $overallocate, int $inUse): ?int
    {
        return $overallocate < 0 ? null : max(0, (int) floor($total * (1 + $overallocate / 100)) - $inUse);
    }

    private static function clamp(mixed $value): int
    {
        return max(0, min(self::MAXIMUM, is_numeric($value) ? (int) $value : 0));
    }

    /**
     * @param  array<array-key, mixed>  $values
     * @return list<int>
     */
    private static function ids(array $values): array
    {
        $ids = array_filter(array_map(fn ($id): int => is_numeric($id) ? (int) $id : 0, $values), fn (int $id): bool => $id > 0);

        return array_slice(array_values(array_unique($ids)), 0, self::LIST_LIMIT);
    }

    private static function table(): Builder
    {
        return DB::table(self::TABLE);
    }
}

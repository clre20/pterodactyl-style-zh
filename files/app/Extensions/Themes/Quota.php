<?php

namespace Pterodactyl\Extensions\Themes;

use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\User;
use Pterodactyl\Models\Server;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\QueryException;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;

/**
 * Resource quotas for self-service servers: an administrator gives each user an allowance
 * of servers, CPU, memory, disk, databases, backups and extra ports, plus the nodes and eggs
 * they may use, and the user creates, resizes and deletes their own servers within it.
 *
 * Every server a user owns counts towards their quota, including ones an administrator made.
 * The global switch and the default quota live in the settings table ("settings::glass:quota_*");
 * per-user overrides live in the glass_quotas table, where a null column means "use the default".
 */
class Quota
{
    /** Totals across all of a user's servers. CPU is in % of one core, memory and disk in MiB. */
    public const RESOURCES = ['servers', 'cpu', 'memory', 'disk', 'databases', 'backups', 'allocations'];

    /** Smallest server a user can create or resize to. */
    public const MINIMUM = ['cpu' => 10, 'memory' => 128, 'disk' => 256];

    /** Largest value accepted for any single resource, to keep the numbers sane. */
    public const MAXIMUM = 10000000;

    private const ENABLED_KEY = 'settings::glass:quota_enabled';
    private const DEFAULT_KEY = 'settings::glass:quota_default';
    private const TABLE = 'glass_quotas';

    private static ?array $defaults = null;

    public static function enabled(): bool
    {
        try {
            return app(SettingsRepositoryInterface::class)->get(self::ENABLED_KEY, '0') === '1';
        } catch (QueryException) {
            return false;
        }
    }

    public static function setEnabled(bool $enabled): void
    {
        app(SettingsRepositoryInterface::class)->set(self::ENABLED_KEY, $enabled ? '1' : '0');
    }

    /**
     * The quota of anyone without their own: nothing until an administrator sets it.
     */
    public static function defaults(): array
    {
        if (self::$defaults !== null) {
            return self::$defaults;
        }

        $stored = null;
        try {
            $stored = json_decode((string) app(SettingsRepositoryInterface::class)->get(self::DEFAULT_KEY, ''), true);
        } catch (QueryException) {
            // Settings table unreachable: fall back to an empty quota.
        }

        return self::$defaults = self::normalise(is_array($stored) ? $stored : []);
    }

    public static function setDefaults(array $values): void
    {
        app(SettingsRepositoryInterface::class)->set(self::DEFAULT_KEY, json_encode(self::normalise($values)));
        self::$defaults = null;
    }

    /**
     * The user's own overrides, exactly as stored: null for anything that follows the default.
     */
    public static function overrides(User $user): array
    {
        $row = self::table()->where('user_id', $user->id)->first();
        $values = array_fill_keys(array_merge(self::RESOURCES, ['nodes', 'eggs']), null);
        if (!$row) {
            return $values;
        }

        foreach (self::RESOURCES as $key) {
            $values[$key] = is_null($row->{$key}) ? null : (int) $row->{$key};
        }
        foreach (['nodes', 'eggs'] as $key) {
            $list = is_null($row->{$key}) ? null : json_decode($row->{$key}, true);
            $values[$key] = is_array($list) ? self::ids($list) : null;
        }

        return $values;
    }

    /**
     * Store the user's overrides; pass null for anything that should follow the default.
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

        $empty = count(array_filter($row, fn ($v) => !is_null($v))) === 0;
        if ($empty) {
            self::table()->where('user_id', $user->id)->delete();

            return;
        }

        $exists = self::table()->where('user_id', $user->id)->exists();
        $row['updated_at'] = now();
        if ($exists) {
            self::table()->where('user_id', $user->id)->update($row);
        } else {
            self::table()->insert(array_merge($row, ['user_id' => $user->id, 'created_at' => now()]));
        }
    }

    /**
     * What the user may use in total: their overrides on top of the default quota.
     */
    public static function limits(User $user): array
    {
        $limits = self::defaults();
        foreach (self::overrides($user) as $key => $value) {
            if (!is_null($value)) {
                $limits[$key] = $value;
            }
        }

        return $limits;
    }

    /**
     * What the user's servers use now. Pass a server to leave it out, e.g. while resizing it.
     */
    public static function usage(User $user, ?Server $except = null): array
    {
        $row = Server::query()
            ->where('owner_id', $user->id)
            ->when($except, fn ($query) => $query->where('id', '!=', $except->id))
            // Aliases are quoted: "databases" is a reserved word in MySQL.
            ->selectRaw('COUNT(*) as `servers`')
            ->selectRaw('IFNULL(SUM(cpu), 0) as `cpu`')
            ->selectRaw('IFNULL(SUM(memory), 0) as `memory`')
            ->selectRaw('IFNULL(SUM(disk), 0) as `disk`')
            ->selectRaw('IFNULL(SUM(database_limit), 0) as `databases`')
            ->selectRaw('IFNULL(SUM(backup_limit), 0) as `backups`')
            ->selectRaw('IFNULL(SUM(allocation_limit), 0) as `allocations`')
            ->first();

        $usage = [];
        foreach (self::RESOURCES as $key) {
            $usage[$key] = (int) ($row->{$key} ?? 0);
        }

        return $usage;
    }

    /**
     * Free memory and disk on a node in MiB, counting overallocation. Null means the node
     * does not limit that resource (overallocation set to -1).
     */
    public static function nodeFree(Node $node): array
    {
        $used = Server::query()->where('node_id', $node->id)
            ->selectRaw('IFNULL(SUM(memory), 0) as memory, IFNULL(SUM(disk), 0) as disk')
            ->first();

        $free = function (int $total, int $over, int $inUse) {
            return $over < 0 ? null : max(0, (int) floor($total * (1 + $over / 100)) - $inUse);
        };

        return [
            'memory' => $free((int) $node->memory, (int) $node->memory_overallocate, (int) $used->memory),
            'disk' => $free((int) $node->disk, (int) $node->disk_overallocate, (int) $used->disk),
        ];
    }

    /**
     * Nodes the user may create servers on, with their free capacity.
     */
    public static function nodesFor(User $user): Collection
    {
        $ids = self::limits($user)['nodes'];

        return Node::query()->with('location')->whereIn('id', $ids ?: [0])->orderBy('name')->get();
    }

    /**
     * Eggs the user may create servers from.
     */
    public static function eggsFor(User $user): Collection
    {
        $ids = self::limits($user)['eggs'];

        return Egg::query()->with('nest')->whereIn('id', $ids ?: [0])->orderBy('name')->get();
    }

    private static function normalise(array $values): array
    {
        $out = [];
        foreach (self::RESOURCES as $key) {
            $out[$key] = self::clamp($values[$key] ?? 0);
        }
        $out['nodes'] = self::ids($values['nodes'] ?? []);
        $out['eggs'] = self::ids($values['eggs'] ?? []);

        return $out;
    }

    private static function clamp(mixed $value): int
    {
        return max(0, min(self::MAXIMUM, (int) $value));
    }

    private static function ids(array $values): array
    {
        return array_values(array_unique(array_filter(array_map('intval', $values), fn ($id) => $id > 0)));
    }

    private static function table()
    {
        return DB::table(self::TABLE);
    }
}

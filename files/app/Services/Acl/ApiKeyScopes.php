<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Acl;

use Illuminate\Support\Facades\DB;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Acl\Api\AdminAcl;
use stdClass;

/**
 * The limits pterodactyl-style-zh adds to API keys, kept in glass_api_key_scopes.
 *
 * An account key can be limited to some servers and to some of the server permissions — the core
 * ones and the theme's tools.* and minecraft.* ones. Within those it still can never do more than
 * its owner. An application key gets read and write access to the theme's admin resources, the way
 * the core r_* columns grant it for nodes or servers.
 *
 * @phpstan-type Scope array{servers: list<string>|null, permissions: list<string>|null}
 */
final class ApiKeyScopes
{
    /** The theme's admin resources an application key can be given access to. */
    public const array ADMIN_RESOURCES = ['glass_usage', 'glass_quotas', 'glass_appearance', 'glass_server_options'];

    private const string TABLE = 'glass_api_key_scopes';

    /** @var array<int, stdClass|false> */
    private static array $rows = [];

    /**
     * The limits of the key the user is signed in with, or null when the request does not come
     * with an account key, or the key has none.
     *
     * @return Scope|null
     */
    public static function current(User $user): ?array
    {
        $token = $user->currentAccessToken();
        if (! $token instanceof ApiKey || $token->key_type !== ApiKey::TYPE_ACCOUNT) {
            return null;
        }

        $scope = self::scope($token);

        return $scope['servers'] === null && $scope['permissions'] === null ? null : $scope;
    }

    /** @return Scope */
    public static function scope(ApiKey $key): array
    {
        $row = self::row($key);

        return [
            'servers' => self::list($row->servers ?? null),
            'permissions' => self::list($row->permissions ?? null),
        ];
    }

    /** Whether the key may be used on the server at all. */
    public static function allowsServer(array $scope, Server $server): bool
    {
        return $scope['servers'] === null || in_array($server->uuid, $scope['servers'], true);
    }

    /** Whether the key may use this server permission. Its owner must still hold it too. */
    public static function allows(array $scope, Server $server, string $permission): bool
    {
        if (! self::allowsServer($scope, $server)) {
            return false;
        }

        if ($scope['permissions'] === null) {
            return true;
        }

        [$group] = explode('.', $permission, 2) + [''];

        return in_array($permission, $scope['permissions'], true) || in_array("$group.*", $scope['permissions'], true);
    }

    /**
     * What the owner holds on the server, cut down to what the key may use. A "*" stands for every
     * permission, so for an owner or an administrator the key's own list takes its place.
     *
     * @param  list<string>  $held
     * @return list<string>
     */
    public static function narrow(array $scope, Server $server, array $held): array
    {
        if (! self::allowsServer($scope, $server)) {
            return [];
        }

        if ($scope['permissions'] === null) {
            return $held;
        }

        if (in_array('*', $held, true)) {
            return $scope['permissions'];
        }

        return array_values(array_filter($held, fn (string $permission): bool => self::allows($scope, $server, $permission)));
    }

    /**
     * @param  list<string>|null  $servers  server uuids, or null for every server
     * @param  list<string>|null  $permissions  permission keys, or null for every permission
     */
    public static function setScope(ApiKey $key, ?array $servers, ?array $permissions): void
    {
        self::write($key, [
            'servers' => $servers === null ? null : json_encode(array_values(array_unique($servers)), JSON_THROW_ON_ERROR),
            'permissions' => $permissions === null ? null : json_encode(array_values(array_unique($permissions)), JSON_THROW_ON_ERROR),
        ]);
    }

    /**
     * An application key's access to the theme's admin resources, as AdminAcl::NONE, READ or
     * READ | WRITE for each.
     *
     * @return array<string, int>
     */
    public static function admin(ApiKey $key): array
    {
        $raw = self::row($key)->admin ?? null;
        $stored = is_string($raw) ? json_decode($raw, true) : null;
        $access = [];
        foreach (self::ADMIN_RESOURCES as $resource) {
            $value = is_array($stored) ? ($stored[$resource] ?? AdminAcl::NONE) : AdminAcl::NONE;
            $access[$resource] = is_int($value) ? $value & (AdminAcl::READ | AdminAcl::WRITE) : AdminAcl::NONE;
        }

        return $access;
    }

    /** @param array<string, int> $access */
    public static function setAdmin(ApiKey $key, array $access): void
    {
        $clean = [];
        foreach (self::ADMIN_RESOURCES as $resource) {
            $clean[$resource] = (int) ($access[$resource] ?? AdminAcl::NONE) & (AdminAcl::READ | AdminAcl::WRITE);
        }

        self::write($key, ['admin' => json_encode($clean, JSON_THROW_ON_ERROR)]);
    }

    public static function adminAllows(ApiKey $key, string $resource, int $action): bool
    {
        return AdminAcl::can(self::admin($key)[$resource] ?? AdminAcl::NONE, $action);
    }

    private static function row(ApiKey $key): stdClass
    {
        if (! array_key_exists($key->id, self::$rows)) {
            $row = DB::table(self::TABLE)->where('api_key_id', $key->id)->first();
            self::$rows[$key->id] = $row instanceof stdClass ? $row : false;
        }

        $row = self::$rows[$key->id];

        return $row === false ? new stdClass : $row;
    }

    /** @param array<string, mixed> $values */
    private static function write(ApiKey $key, array $values): void
    {
        $exists = DB::table(self::TABLE)->where('api_key_id', $key->id)->exists();
        DB::table(self::TABLE)->updateOrInsert(
            ['api_key_id' => $key->id],
            [...$values, 'updated_at' => now(), ...($exists ? [] : ['created_at' => now()])],
        );
        unset(self::$rows[$key->id]);
    }

    /** @return list<string>|null */
    private static function list(mixed $raw): ?array
    {
        if (! is_string($raw)) {
            return null;
        }

        $decoded = json_decode($raw, true);

        return is_array($decoded) ? array_values(array_filter($decoded, 'is_string')) : null;
    }
}

<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Minecraft;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Throwable;

/**
 * The UUID a player name maps to, which whitelist.json and the other lists need when they are
 * edited while the server is stopped. Servers that verify accounts use the UUID Mojang gives the
 * name; servers that do not derive it from the name itself, as the game does.
 */
final class MojangProfiles
{
    /** Java Edition names. */
    public const string NAME_PATTERN = '/^[A-Za-z0-9_]{2,16}$/D';

    public const string FOUND = 'found';

    public const string NOT_FOUND = 'not_found';

    public const string UNAVAILABLE = 'unavailable';

    public const string THROTTLED = 'throttled';

    /** Lookups one user may send to Mojang a minute. */
    private const int USER_LOOKUPS_PER_MINUTE = 10;

    /** Lookups the whole panel may send to Mojang a minute, well under Mojang's own limit. */
    private const int PANEL_LOOKUPS_PER_MINUTE = 120;

    /**
     * @return array{status: string, uuid?: string, name?: string}
     */
    public function resolve(string $name, bool $onlineMode, int|string $userId): array
    {
        if (preg_match(self::NAME_PATTERN, $name) !== 1) {
            return ['status' => self::NOT_FOUND];
        }

        if (! $onlineMode) {
            return ['status' => self::FOUND, 'uuid' => $this->offlineUuid($name), 'name' => $name];
        }

        $key = 'minecraft:profile:'.mb_strtolower($name);
        $cached = Cache::get($key);
        if (is_array($cached) && is_string($cached['status'] ?? null)) {
            $uuid = $cached['uuid'] ?? null;
            $cachedName = $cached['name'] ?? null;

            return is_string($uuid) && is_string($cachedName)
                ? ['status' => $cached['status'], 'uuid' => $uuid, 'name' => $cachedName]
                : ['status' => $cached['status']];
        }

        // Only lookups that reach Mojang count against the limits; cached names are free.
        if (RateLimiter::tooManyAttempts("minecraft-profile:user:$userId", self::USER_LOOKUPS_PER_MINUTE)
            || RateLimiter::tooManyAttempts('minecraft-profile:panel', self::PANEL_LOOKUPS_PER_MINUTE)) {
            return ['status' => self::THROTTLED];
        }
        RateLimiter::hit("minecraft-profile:user:$userId", 60);
        RateLimiter::hit('minecraft-profile:panel', 60);

        try {
            $response = Http::connectTimeout(2)->timeout(4)->acceptJson()
                ->get('https://api.mojang.com/users/profiles/minecraft/'.rawurlencode($name));
        } catch (Throwable) {
            return ['status' => self::UNAVAILABLE];
        }

        $id = $response->ok() ? $response->json('id') : null;
        if (is_string($id) && preg_match('/^[0-9a-f]{32}$/iD', $id) === 1) {
            $found = $response->json('name');
            $result = [
                'status' => self::FOUND,
                'uuid' => $this->dashed($id),
                'name' => is_string($found) && preg_match(self::NAME_PATTERN, $found) === 1 ? $found : $name,
            ];
            Cache::put($key, $result, now()->addDay());

            return $result;
        }

        // 204 and 404 both mean that nobody has the name; anything else is a failed lookup.
        if (in_array($response->status(), [204, 404], true)) {
            $result = ['status' => self::NOT_FOUND];
            Cache::put($key, $result, now()->addMinutes(10));

            return $result;
        }

        return ['status' => self::UNAVAILABLE];
    }

    /** The UUID an offline-mode server gives a name: a v3 UUID of "OfflinePlayer:<name>". */
    public function offlineUuid(string $name): string
    {
        $hash = md5('OfflinePlayer:'.$name, true);
        $hash[6] = chr((ord($hash[6]) & 0x0F) | 0x30);
        $hash[8] = chr((ord($hash[8]) & 0x3F) | 0x80);

        return $this->dashed(bin2hex($hash));
    }

    private function dashed(string $hex): string
    {
        $hex = mb_strtolower($hex);

        return implode('-', [
            mb_substr($hex, 0, 8),
            mb_substr($hex, 8, 4),
            mb_substr($hex, 12, 4),
            mb_substr($hex, 16, 4),
            mb_substr($hex, 20, 12),
        ]);
    }
}

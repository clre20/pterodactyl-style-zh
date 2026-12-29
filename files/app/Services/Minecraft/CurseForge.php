<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Minecraft;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Models\Setting;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * CurseForge as a source of mods and plugins (pterodactyl-style-zh). CurseForge's API needs a key,
 * which an administrator sets in Admin → Settings → Integrations; without one CurseForge is not
 * offered at all.
 */
final class CurseForge
{
    public const string API = 'https://api.curseforge.com/v1';

    /** Minecraft on CurseForge. */
    public const int GAME = 432;

    /** CurseForge's classes for mods and for Bukkit plugins. */
    public const array CLASSES = ['mods' => 6, 'plugins' => 5];

    /** Modrinth loader names to CurseForge's mod loader types. */
    public const array LOADERS = ['forge' => 1, 'fabric' => 4, 'quilt' => 5, 'neoforge' => 6];

    /** Where CurseForge serves its files from. */
    public const array DOWNLOAD_HOSTS = ['edge.forgecdn.net', 'mediafilez.forgecdn.net'];

    private const string KEY = 'settings::glass:curseforge_key';

    public static function key(): ?string
    {
        $stored = Setting::fetch(self::KEY);
        if (! is_string($stored) || $stored === '') {
            return null;
        }

        try {
            return Crypt::decryptString($stored);
        } catch (DecryptException) {
            return null;
        }
    }

    public static function enabled(): bool
    {
        return self::key() !== null;
    }

    public static function setKey(?string $key): void
    {
        $key = $key === null ? '' : mb_trim($key);
        Setting::put(self::KEY, $key === '' ? '' : Crypt::encryptString($key));
        Cache::forget('curseforge:check');
    }

    /** Asks CurseForge whether the key works. */
    public static function check(string $key): bool
    {
        try {
            return Http::timeout(8)->acceptJson()->withHeaders(['x-api-key' => $key])->get(self::API.'/games/'.self::GAME)->successful();
        } catch (ConnectionException) {
            return false;
        }
    }

    /**
     * @param  array<string, scalar>  $query
     * @return array<array-key, mixed>
     */
    public static function get(string $path, array $query, int $cacheSeconds): array
    {
        $key = self::key();
        throw_if($key === null, HttpException::class, Response::HTTP_NOT_FOUND, __('CurseForge is not set up on this panel.'));

        $cacheKey = 'curseforge:'.sha1($path.'?'.http_build_query($query));
        $cached = Cache::get($cacheKey);
        if (is_array($cached)) {
            return $cached;
        }

        try {
            $response = Http::timeout(10)->acceptJson()->withHeaders(['x-api-key' => $key])->get(self::API.$path, $query);
        } catch (ConnectionException) {
            throw new HttpException(Response::HTTP_BAD_GATEWAY, __('CurseForge could not be reached. Try again in a moment.'));
        }

        throw_if(in_array($response->status(), [Response::HTTP_UNAUTHORIZED, Response::HTTP_FORBIDDEN], true), HttpException::class, Response::HTTP_BAD_GATEWAY, __('CurseForge refused the panel\'s API key. An administrator needs to check it.'));
        throw_unless($response->successful(), HttpException::class, Response::HTTP_BAD_GATEWAY, __('CurseForge could not be reached. Try again in a moment.'));

        $data = (array) $response->json();
        Cache::put($cacheKey, $data, $cacheSeconds);

        return $data;
    }
}

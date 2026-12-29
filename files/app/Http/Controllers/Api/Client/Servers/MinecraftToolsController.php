<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Contracts\Files\DeletesFiles;
use Pterodactyl\Contracts\Files\ListsDirectories;
use Pterodactyl\Contracts\Files\PullsFiles;
use Pterodactyl\Contracts\Files\ReadsFileContents;
use Pterodactyl\Contracts\Files\RenamesFiles;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Pterodactyl\Exceptions\Http\Server\FileSizeTooLargeException;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ManageServerFilesRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ReadAddonsRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ReadMotdRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ReadServerFilesRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ReadVersionsRequest;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Minecraft\CurseForge;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * The Minecraft tools of pterodactyl-style-zh beyond players and server.properties: the mods and
 * plugins in the server's folders, installing new ones from Modrinth, the game versions, and the
 * logs and crash reports the crash analysis reads.
 */
class MinecraftToolsController extends ClientApiController
{
    /** @var array<string, string> */
    private const array FOLDERS = ['mods' => '/mods', 'plugins' => '/plugins'];

    /** @var array<string, string> */
    private const array LOG_FOLDERS = ['crash-reports' => '/crash-reports', 'logs' => '/logs'];

    private const string MODRINTH = 'https://api.modrinth.com/v2';

    /** Downloads are only taken from Modrinth's and CurseForge's own file hosts. */
    private const array DOWNLOAD_HOSTS = ['cdn.modrinth.com', ...CurseForge::DOWNLOAD_HOSTS];

    private const int MAX_LOG_BYTES = 8_388_608;

    /**
     * @return array{object: string, attributes: array{exists: bool, files: list<array<string, mixed>>}}
     */
    public function addons(ReadAddonsRequest $request, ListsDirectories $files, Server $server): array
    {
        $folder = $this->folder($request);
        $listing = $this->listOrNull($files, $server, $folder);

        $addons = [];
        $folders = [];
        foreach ($listing ?? [] as $file) {
            $name = (string) ($file['name'] ?? '');
            // Plugins keep their settings in a folder of their own beside the jar.
            if (($file['directory'] ?? false) === true) {
                $folders[] = $name;

                continue;
            }
            if (! ($file['file'] ?? false) || preg_match('/\.(jar|zip)(\.disabled)?$/i', $name) !== 1) {
                continue;
            }

            $addons[] = [
                'name' => $name,
                'enabled' => ! str_ends_with(mb_strtolower($name), '.disabled'),
                'size' => (int) ($file['size'] ?? 0),
                'modified' => $file['modified'] ?? null,
            ];
        }

        usort($addons, fn (array $a, array $b): int => strcasecmp($a['name'], $b['name']));

        sort($folders, SORT_NATURAL | SORT_FLAG_CASE);

        return ['object' => 'minecraft_addons', 'attributes' => ['exists' => $listing !== null, 'files' => $addons, 'folders' => $folders]];
    }

    public function toggle(ManageServerFilesRequest $request, RenamesFiles $files, Server $server): Response
    {
        $request->validate(['name' => ['required', 'string', 'max:255'], 'enabled' => ['required', 'boolean']]);
        $folder = $this->folder($request);
        $name = $this->fileName($request->string('name')->toString());
        $enabled = $request->boolean('enabled');
        $base = preg_replace('/\.disabled$/i', '', $name) ?? $name;
        $target = $enabled ? $base : "$base.disabled";

        if ($target !== $name) {
            $files->rename($server, $folder, [['from' => $name, 'to' => $target]]);
            Activity::event('server:minecraft.addon-'.($enabled ? 'enable' : 'disable'))->property(['file' => mb_ltrim("$folder/$base", '/')])->log();
        }

        return $this->returnNoContent();
    }

    public function delete(ManageServerFilesRequest $request, DeletesFiles $files, Server $server): Response
    {
        throw_unless($request->user()->can(Permissions::FileDelete->value, $server), AccessDeniedHttpException::class);
        $request->validate(['names' => ['required', 'array', 'min:1', 'max:100'], 'names.*' => ['string', 'max:255']]);
        $folder = $this->folder($request);
        $names = array_map($this->fileName(...), $request->input('names'));

        $files->delete($server, $folder, $names);
        Activity::event('server:minecraft.addon-delete')->property(['files' => array_map(fn (string $name): string => mb_ltrim("$folder/$name", '/'), $names)])->log();

        return $this->returnNoContent();
    }

    public function install(ManageServerFilesRequest $request, PullsFiles $files, Server $server): Response
    {
        throw_unless($request->user()->can(Permissions::FileCreate->value, $server), AccessDeniedHttpException::class);
        $request->validate(['url' => ['required', 'url', 'max:2048'], 'filename' => ['required', 'string', 'max:255']]);
        $folder = $this->folder($request);
        $url = $request->string('url')->toString();
        $host = mb_strtolower((string) parse_url($url, PHP_URL_HOST));

        throw_unless(str_starts_with($url, 'https://') && in_array($host, self::DOWNLOAD_HOSTS, true), HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('Only files from Modrinth or CurseForge can be installed here.'));

        $name = $this->fileName($request->string('filename')->toString());
        throw_unless(preg_match('/\.(jar|zip)$/i', $name) === 1, HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('Only .jar and .zip files can be installed.'));

        $files->pull($server, $url, $folder, ['filename' => $name, 'use_header' => false, 'foreground' => true]);
        Activity::event('server:minecraft.addon-install')->property(['file' => mb_ltrim("$folder/$name", '/'), 'url' => $url])->log();

        return $this->returnNoContent();
    }

    /**
     * The server's icon, server-icon.png, as the multiplayer list shows it; null when there is none.
     *
     * @return array{object: string, attributes: array{icon: string|null}}
     */
    public function icon(ReadMotdRequest $request, ReadsFileContents $files, Server $server): array
    {
        try {
            $png = $files->read($server, '/server-icon.png', 262_144);
        } catch (DaemonConnectionException|FileSizeTooLargeException) {
            $png = null;
        }

        $valid = is_string($png) && str_starts_with($png, "\x89PNG");

        return ['object' => 'minecraft_icon', 'attributes' => ['icon' => $valid ? 'data:image/png;base64,'.base64_encode($png) : null]];
    }

    /**
     * Where mods and plugins can be found: Modrinth always, CurseForge once an administrator set its key.
     *
     * @return array{object: string, attributes: array{sources: list<string>}}
     */
    public function sources(ReadAddonsRequest $request, Server $server): array
    {
        return ['object' => 'minecraft_addon_sources', 'attributes' => ['sources' => CurseForge::enabled() ? ['modrinth', 'curseforge'] : ['modrinth']]];
    }

    /**
     * Projects on CurseForge, most popular first, or the best matches for a search.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function curseforgeSearch(ReadAddonsRequest $request, Server $server): array
    {
        $request->validate([
            'query' => ['nullable', 'string', 'max:100'],
            'loader' => ['nullable', 'string', 'max:32', 'regex:/^[a-z0-9_-]*$/'],
            'version' => ['nullable', 'string', 'max:32', 'regex:/^[\w.-]*$/'],
            'offset' => ['nullable', 'integer', 'min:0', 'max:9980'],
        ]);

        $kind = $this->kind($request);
        $query = [
            'gameId' => CurseForge::GAME,
            'classId' => CurseForge::CLASSES[$kind],
            'searchFilter' => $request->string('query')->toString(),
            'sortField' => $request->filled('query') ? 1 : 2,
            'sortOrder' => 'desc',
            'pageSize' => 20,
            'index' => $request->integer('offset'),
        ];
        if ($request->filled('version')) {
            $query['gameVersion'] = $request->string('version')->toString();
        }
        $loader = CurseForge::LOADERS[$request->string('loader')->toString()] ?? null;
        if ($kind === 'mods' && $loader !== null) {
            $query['modLoaderType'] = $loader;
        }

        $result = CurseForge::get('/mods/search', $query, 300);

        return [
            'object' => 'curseforge_search',
            'attributes' => [
                'total' => min((int) ($result['pagination']['totalCount'] ?? 0), 10000),
                'hits' => array_values(array_map(fn (array $mod): array => [
                    'id' => (string) ($mod['id'] ?? ''),
                    'slug' => (string) ($mod['slug'] ?? ''),
                    'title' => (string) ($mod['name'] ?? ''),
                    'description' => (string) ($mod['summary'] ?? ''),
                    'author' => (string) ($mod['authors'][0]['name'] ?? ''),
                    'downloads' => (int) ($mod['downloadCount'] ?? 0),
                    'icon' => is_string($mod['logo']['thumbnailUrl'] ?? null) ? $mod['logo']['thumbnailUrl'] : null,
                    'categories' => array_values(array_slice(array_filter(array_map(fn ($category) => is_array($category) ? ($category['name'] ?? null) : null, (array) ($mod['categories'] ?? [])), 'is_string'), 0, 3)),
                    'versions' => array_values(array_slice(array_unique(array_filter(array_map(fn ($index) => is_array($index) ? ($index['gameVersion'] ?? null) : null, (array) ($mod['latestFilesIndexes'] ?? [])), 'is_string')), 0, 6)),
                    'url' => is_string($mod['links']['websiteUrl'] ?? null) ? $mod['links']['websiteUrl'] : null,
                ], array_filter((array) ($result['data'] ?? []), 'is_array'))),
            ],
        ];
    }

    /**
     * A CurseForge project's files, newest first, in the same shape as Modrinth's versions. Files
     * their author does not let other sites hand out have no download address and are left out.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function curseforgeFiles(ReadAddonsRequest $request, Server $server, string $project): array
    {
        throw_unless(preg_match('/^\d{1,10}$/', $project) === 1, HttpException::class, Response::HTTP_NOT_FOUND);

        $result = CurseForge::get("/mods/$project/files", ['pageSize' => 50], 300);
        $releaseTypes = [1 => 'release', 2 => 'beta', 3 => 'alpha'];

        $files = [];
        foreach (array_filter((array) ($result['data'] ?? []), 'is_array') as $file) {
            if (! is_string($file['downloadUrl'] ?? null)) {
                continue;
            }

            $versions = array_values(array_filter((array) ($file['gameVersions'] ?? []), 'is_string'));
            $loaders = array_values(array_map('mb_strtolower', array_filter($versions, fn (string $value): bool => preg_match('/^(Forge|Fabric|Quilt|NeoForge|Bukkit|Spigot|Paper)$/i', $value) === 1)));
            $files[] = [
                'id' => (string) ($file['id'] ?? ''),
                'name' => (string) ($file['displayName'] ?? ''),
                'number' => (string) ($file['fileName'] ?? ''),
                'type' => $releaseTypes[(int) ($file['releaseType'] ?? 1)] ?? 'release',
                'published' => $file['fileDate'] ?? null,
                'loaders' => $loaders,
                'game_versions' => array_values(array_filter($versions, fn (string $value): bool => preg_match('/^\d+\.\d+/', $value) === 1)),
                'file' => ['url' => $file['downloadUrl'], 'name' => (string) ($file['fileName'] ?? 'addon.jar'), 'size' => (int) ($file['fileLength'] ?? 0)],
            ];
        }

        return ['object' => 'curseforge_files', 'attributes' => ['versions' => $files]];
    }

    /**
     * Projects on Modrinth for this kind of server, newest version first.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function search(ReadAddonsRequest $request, Server $server): array
    {
        $request->validate([
            'query' => ['nullable', 'string', 'max:100'],
            'loader' => ['nullable', 'string', 'max:32', 'regex:/^[a-z0-9_-]*$/'],
            'version' => ['nullable', 'string', 'max:32', 'regex:/^[\w.-]*$/'],
            'offset' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ]);

        $kind = $this->kind($request);
        $facets = [[$kind === 'mods' ? 'project_type:mod' : 'project_type:plugin']];
        if ($request->filled('loader')) {
            $facets[] = ['categories:'.$request->string('loader')];
        }
        if ($request->filled('version')) {
            $facets[] = ['versions:'.$request->string('version')];
        }
        $facets[] = ['server_side:required', 'server_side:optional'];

        $query = [
            'query' => $request->string('query')->toString(),
            'facets' => json_encode($facets, JSON_THROW_ON_ERROR),
            'index' => $request->filled('query') ? 'relevance' : 'downloads',
            'limit' => 20,
            'offset' => $request->integer('offset'),
        ];

        $result = $this->modrinth('/search', $query, 300);
        $hits = is_array($result['hits'] ?? null) ? $result['hits'] : [];

        return [
            'object' => 'modrinth_search',
            'attributes' => [
                'total' => (int) ($result['total_hits'] ?? 0),
                'hits' => array_values(array_map(fn (array $hit): array => [
                    'id' => (string) ($hit['project_id'] ?? ''),
                    'slug' => (string) ($hit['slug'] ?? ''),
                    'title' => (string) ($hit['title'] ?? ''),
                    'description' => (string) ($hit['description'] ?? ''),
                    'author' => (string) ($hit['author'] ?? ''),
                    'downloads' => (int) ($hit['downloads'] ?? 0),
                    'icon' => is_string($hit['icon_url'] ?? null) ? $hit['icon_url'] : null,
                    'categories' => array_values(array_filter((array) ($hit['display_categories'] ?? []), 'is_string')),
                    'versions' => array_values(array_slice(array_reverse(array_filter((array) ($hit['versions'] ?? []), 'is_string')), 0, 6)),
                ], array_filter($hits, 'is_array'))),
            ],
        ];
    }

    /**
     * A project's versions that fit the loader and game version, each with its main file.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function projectVersions(ReadAddonsRequest $request, Server $server, string $project): array
    {
        throw_unless(preg_match('/^[\w-]{1,64}$/', $project) === 1, HttpException::class, Response::HTTP_NOT_FOUND);
        $request->validate([
            'loader' => ['nullable', 'string', 'max:32', 'regex:/^[a-z0-9_-]*$/'],
            'version' => ['nullable', 'string', 'max:32', 'regex:/^[\w.-]*$/'],
        ]);

        $query = [];
        if ($request->filled('loader')) {
            $query['loaders'] = json_encode([$request->string('loader')->toString()], JSON_THROW_ON_ERROR);
        }
        if ($request->filled('version')) {
            $query['game_versions'] = json_encode([$request->string('version')->toString()], JSON_THROW_ON_ERROR);
        }

        $versions = $this->modrinth("/project/$project/version", $query, 300);

        return [
            'object' => 'modrinth_versions',
            'attributes' => [
                'versions' => array_values(array_filter(array_map(function (mixed $version): ?array {
                    if (! is_array($version)) {
                        return null;
                    }
                    $files = array_values(array_filter((array) ($version['files'] ?? []), 'is_array'));
                    $file = collect($files)->firstWhere('primary', true) ?? ($files[0] ?? null);
                    if (! is_array($file) || ! is_string($file['url'] ?? null)) {
                        return null;
                    }

                    return [
                        'id' => (string) ($version['id'] ?? ''),
                        'name' => (string) ($version['name'] ?? ''),
                        'number' => (string) ($version['version_number'] ?? ''),
                        'type' => (string) ($version['version_type'] ?? 'release'),
                        'published' => $version['date_published'] ?? null,
                        'loaders' => array_values(array_filter((array) ($version['loaders'] ?? []), 'is_string')),
                        'game_versions' => array_values(array_filter((array) ($version['game_versions'] ?? []), 'is_string')),
                        'file' => ['url' => $file['url'], 'name' => (string) ($file['filename'] ?? 'addon.jar'), 'size' => (int) ($file['size'] ?? 0)],
                    ];
                }, array_slice($versions, 0, 100)))),
            ],
        ];
    }

    /**
     * The game's release versions, newest first, from Mojang's version list.
     *
     * @return array{object: string, attributes: array{latest: string|null, versions: list<array{id: string, type: string, released: string|null}>}}
     */
    public function versions(ReadVersionsRequest $request, Server $server): array
    {
        $manifest = Cache::remember('minecraft:version-manifest', now()->addHours(6), function (): array {
            try {
                $response = Http::timeout(8)->acceptJson()->get('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
            } catch (ConnectionException) {
                return [];
            }

            return $response->successful() && is_array($response->json()) ? $response->json() : [];
        });

        $snapshots = $request->boolean('snapshots');
        $versions = [];
        foreach ((array) ($manifest['versions'] ?? []) as $version) {
            if (! is_array($version) || ! is_string($version['id'] ?? null)) {
                continue;
            }
            $type = (string) ($version['type'] ?? '');
            if ($type === 'release' || ($snapshots && $type === 'snapshot')) {
                $versions[] = ['id' => $version['id'], 'type' => $type, 'released' => $version['releaseTime'] ?? null];
            }
        }

        return [
            'object' => 'minecraft_versions',
            'attributes' => [
                'latest' => is_string($manifest['latest']['release'] ?? null) ? $manifest['latest']['release'] : null,
                'versions' => array_slice($versions, 0, 400),
            ],
        ];
    }

    /**
     * The crash reports and log files, newest first.
     *
     * @return array{object: string, attributes: array{files: list<array{path: string, folder: string, name: string, size: int, modified: string|null}>}}
     */
    public function logs(ReadServerFilesRequest $request, ListsDirectories $files, Server $server): array
    {
        $found = [];
        foreach (self::LOG_FOLDERS as $folder => $path) {
            foreach ($this->listOrNull($files, $server, $path) ?? [] as $file) {
                $name = (string) ($file['name'] ?? '');
                if (! ($file['file'] ?? false) || preg_match('/\.(txt|log)$/i', $name) !== 1) {
                    continue;
                }
                $found[] = [
                    'path' => "$path/$name",
                    'folder' => $folder,
                    'name' => $name,
                    'size' => (int) ($file['size'] ?? 0),
                    'modified' => $file['modified'] ?? null,
                ];
            }
        }

        usort($found, fn (array $a, array $b): int => strcmp((string) $b['modified'], (string) $a['modified']));

        return ['object' => 'minecraft_logs', 'attributes' => ['files' => array_slice($found, 0, 60)]];
    }

    /**
     * One crash report or log file. Only the server's crash-reports and logs folders can be read here.
     *
     * @return array{object: string, attributes: array{path: string, content: string}}
     */
    public function log(ReadServerFilesRequest $request, ReadsFileContents $files, Server $server): array
    {
        $request->validate(['path' => ['required', 'string', 'max:300']]);
        $path = $request->string('path')->toString();

        throw_unless(preg_match('#^/(crash-reports|logs)/[^/\\\\]+\.(txt|log)$#i', $path) === 1 && ! str_contains($path, '..'), HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('Only crash reports and logs can be read here.'));

        try {
            $content = $files->read($server, $path, self::MAX_LOG_BYTES);
        } catch (FileSizeTooLargeException) {
            throw new HttpException(Response::HTTP_UNPROCESSABLE_ENTITY, __('The file is too large to analyse here. Download it from the file manager instead.'));
        }

        return ['object' => 'minecraft_log', 'attributes' => ['path' => $path, 'content' => mb_convert_encoding($content, 'UTF-8', 'UTF-8')]];
    }

    private function kind(Request $request): string
    {
        $kind = $request->string('kind')->toString();

        throw_unless(isset(self::FOLDERS[$kind]), HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('Choose mods or plugins.'));

        return $kind;
    }

    private function folder(Request $request): string
    {
        return self::FOLDERS[$this->kind($request)];
    }

    /** A plain file name inside the folder; anything that would leave it is refused. */
    private function fileName(string $name): string
    {
        $name = mb_trim($name);

        throw_if($name === '' || str_contains($name, '/') || str_contains($name, '\\') || str_starts_with($name, '.') || str_contains($name, "\0"), HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('That is not a valid file name.'));

        return $name;
    }

    /**
     * @return list<array<string, mixed>>|null
     */
    private function listOrNull(ListsDirectories $files, Server $server, string $path): ?array
    {
        try {
            return $files->list($server, $path);
        } catch (DaemonConnectionException $exception) {
            if (in_array($exception->getStatusCode(), [Response::HTTP_NOT_FOUND, Response::HTTP_BAD_REQUEST], true)) {
                return null;
            }

            throw $exception;
        }
    }

    /**
     * @param  array<string, mixed>  $query
     * @return array<array-key, mixed>
     */
    private function modrinth(string $path, array $query, int $cacheSeconds): array
    {
        $key = 'modrinth:'.sha1($path.'?'.http_build_query($query));

        $cached = Cache::get($key);
        if (is_array($cached)) {
            return $cached;
        }

        try {
            $response = Http::timeout(10)
                ->acceptJson()
                ->withUserAgent('pterodactyl-style-zh/'.config('style-zh.version', 'dev').' (Pterodactyl panel theme)')
                ->get(self::MODRINTH.$path, $query);
        } catch (ConnectionException) {
            throw new HttpException(Response::HTTP_BAD_GATEWAY, __('Modrinth could not be reached. Try again in a moment.'));
        }

        if ($response->status() === Response::HTTP_NOT_FOUND) {
            return [];
        }

        throw_unless($response->successful(), HttpException::class, Response::HTTP_BAD_GATEWAY, __('Modrinth could not be reached. Try again in a moment.'));

        $data = $response->json();
        $data = is_array($data) ? $data : [];
        Cache::put($key, $data, $cacheSeconds);

        return $data;
    }
}

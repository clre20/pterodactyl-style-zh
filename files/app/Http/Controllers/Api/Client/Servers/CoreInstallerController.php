<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Contracts\Files\DecompressesFiles;
use Pterodactyl\Contracts\Files\DeletesFiles;
use Pterodactyl\Contracts\Files\ListsDirectories;
use Pterodactyl\Contracts\Files\PullsFiles;
use Pterodactyl\Contracts\Servers\UpdatesServerDockerImage;
use Pterodactyl\Data\ServerState;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Facades\Daemon;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\InstallCoreRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ReadVersionsRequest;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\Setting;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Installing a Minecraft server core (pterodactyl-style-zh): every core MCJars knows, from Vanilla,
 * Paper and Fabric to Forge, proxies and limbos, each version and build, put into the server's
 * files through Wings. MCJars describes each build as steps — download, unzip, remove — which run
 * a group at a time; downloads run in Wings' background, and each check of the progress moves the
 * install on once they are complete, so no request has to wait for a large download.
 */
class CoreInstallerController extends ClientApiController
{
    private const string API = 'https://versions.mcjars.app/api/v2';

    /** Seconds an install's plan is kept; a stalled one is given up after this. */
    private const int PLAN_SECONDS = 3600;

    /** Seconds a download may show no progress before the install is given up. */
    private const int STALL_SECONDS = 180;

    /**
     * The cores, grouped as MCJars groups them, with how many versions and builds each has.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function types(ReadVersionsRequest $request, Server $server): array
    {
        $data = $this->mcjars('/types', 3600);
        $groups = [];

        foreach ((array) ($data['types'] ?? []) as $group => $types) {
            if (! is_string($group) || ! is_array($types)) {
                continue;
            }

            $entries = [];
            foreach ($types as $key => $type) {
                if (! is_string($key) || ! is_array($type)) {
                    continue;
                }

                $entries[] = [
                    'key' => $key,
                    'name' => (string) ($type['name'] ?? $key),
                    'icon' => is_string($type['icon'] ?? null) ? $type['icon'] : null,
                    'color' => is_string($type['color'] ?? null) ? $type['color'] : null,
                    'description' => (string) ($type['description'] ?? ''),
                    'homepage' => is_string($type['homepage'] ?? null) ? $type['homepage'] : null,
                    'categories' => array_values(array_filter((array) ($type['categories'] ?? []), 'is_string')),
                    'experimental' => (bool) ($type['experimental'] ?? false),
                    'deprecated' => (bool) ($type['deprecated'] ?? false),
                    'versions' => (int) ($type['versions']['minecraft'] ?? 0),
                    'builds' => (int) ($type['builds'] ?? 0),
                ];
            }

            $groups[] = ['key' => $group, 'types' => $entries];
        }

        $installed = json_decode((string) Setting::fetch($this->installedKey($server)), true);

        return [
            'object' => 'minecraft_cores',
            'attributes' => [
                'groups' => $groups,
                // The core this panel last installed, which tells it apart from the egg's name.
                'installed' => is_array($installed) ? $installed : null,
            ],
        ];
    }

    /**
     * A core's game versions, newest first.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function versions(ReadVersionsRequest $request, Server $server, string $type): array
    {
        $type = $this->type($type);
        $data = $this->mcjars("/builds/$type", 900);
        $versions = [];

        foreach ((array) ($data['builds'] ?? []) as $id => $version) {
            if (! is_array($version)) {
                continue;
            }

            $versions[] = [
                'id' => (string) $id,
                'type' => mb_strtolower((string) ($version['type'] ?? 'release')),
                'supported' => (bool) ($version['supported'] ?? false),
                'java' => is_int($version['java'] ?? null) ? $version['java'] : null,
                'builds' => (int) ($version['builds'] ?? 0),
                'created' => $version['created'] ?? null,
                'latest' => is_array($version['latest'] ?? null) ? (string) ($version['latest']['name'] ?? '') : null,
            ];
        }

        // MCJars lists oldest first.
        return ['object' => 'minecraft_core_versions', 'attributes' => ['versions' => array_reverse($versions)]];
    }

    /**
     * The builds of one version of a core, newest first.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function builds(ReadVersionsRequest $request, Server $server, string $type, string $version): array
    {
        return [
            'object' => 'minecraft_core_builds',
            'attributes' => [
                'builds' => array_map(fn (array $build): array => [
                    'id' => (int) $build['id'],
                    'name' => (string) ($build['name'] ?? ''),
                    'experimental' => (bool) ($build['experimental'] ?? false),
                    'created' => $build['created'] ?? null,
                    'changes' => array_values(array_slice(array_filter((array) ($build['changes'] ?? []), 'is_string'), 0, 5)),
                    'size' => (int) ($build['jarSize'] ?? $build['zipSize'] ?? 0),
                ], $this->buildList($this->type($type), $this->version($version))),
            ],
        ];
    }

    /**
     * Starts installing a build. The server has to be stopped.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function install(
        InstallCoreRequest $request,
        DeletesFiles $deletes,
        PullsFiles $pulls,
        DecompressesFiles $unzips,
        Server $server,
    ): array {
        $type = $this->type($request->string('type')->toString());
        $version = $this->version($request->string('version')->toString());
        $buildId = $request->integer('build');

        // Asked fresh: the panel's cached state lags a server that was just stopped.
        try {
            $running = ServerState::fromDaemon(Daemon::server($server)->details())->state;
        } catch (DaemonConnectionException) {
            $running = 'unknown';
        }
        throw_unless(in_array($running, ['offline', 'stopped'], true), ConflictHttpException::class, __('Stop the server before installing another core.'));

        $build = collect($this->buildList($type, $version))->firstWhere('id', $buildId)
            ?? throw new NotFoundHttpException(__('That build does not exist.'));

        $groups = [];
        foreach ((array) ($build['installation'] ?? []) as $group) {
            $steps = array_values(array_filter((array) $group, fn (mixed $step): bool => is_array($step) && in_array($step['type'] ?? null, ['download', 'unzip', 'remove'], true)));
            if ($steps !== []) {
                $groups[] = $steps;
            }
        }
        throw_if($groups === [], HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('This build cannot be installed from the panel.'));

        // The startup command runs the egg's jar variable; the core goes in under that name.
        $jar = $this->jarName($server);
        foreach ($groups as &$steps) {
            foreach ($steps as &$step) {
                if (($step['type'] ?? null) === 'download' && ($step['file'] ?? null) === 'server.jar') {
                    $step['file'] = $jar;
                }
            }
        }
        unset($steps, $step);

        $plan = [
            'type' => $type,
            'version' => $version,
            'build' => (string) ($build['name'] ?? $buildId),
            'groups' => $groups,
            'group' => 0,
            'pending' => [],
            'status' => 'running',
            'message' => null,
            'started' => time(),
            'java' => $this->javaFor($type, $version),
        ];

        $plan = $this->runGroup($server, $plan, $deletes, $pulls, $unzips);
        Cache::put($this->planKey($server), $plan, self::PLAN_SECONDS);

        Activity::event('server:minecraft.core-install')
            ->property(['core' => $type, 'version' => $version, 'build' => $plan['build']])
            ->log();

        return $this->progressResponse($plan);
    }

    /**
     * How the install is going; moves it on to its next steps once the downloads of the current
     * ones have finished.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function progress(
        ReadVersionsRequest $request,
        ListsDirectories $files,
        DeletesFiles $deletes,
        PullsFiles $pulls,
        DecompressesFiles $unzips,
        UpdatesServerDockerImage $images,
        Server $server,
    ): array {
        $plan = Cache::get($this->planKey($server));
        if (! is_array($plan)) {
            return ['object' => 'minecraft_core_install', 'attributes' => ['status' => 'idle']];
        }

        if ($plan['status'] === 'running') {
            $plan = $this->checkDownloads($server, $plan, $files);

            while ($plan['status'] === 'running' && $plan['pending'] === []) {
                $plan['group']++;
                if ($plan['group'] >= count($plan['groups'])) {
                    $plan['status'] = 'done';
                    Setting::put($this->installedKey($server), (string) json_encode([
                        'type' => $plan['type'],
                        'version' => $plan['version'],
                        'build' => $plan['build'],
                        'installed' => now()->toAtomString(),
                    ]));
                    $plan['image'] = $this->matchJava($server, $plan['java'], $images, $request->user()->can(Permissions::StartupDockerImage->value, $server));
                    break;
                }
                $plan = $this->runGroup($server, $plan, $deletes, $pulls, $unzips);
            }

            Cache::put($this->planKey($server), $plan, self::PLAN_SECONDS);
        }

        return $this->progressResponse($plan);
    }

    /**
     * Runs the steps of the plan's current group: removes and unzips at once, downloads in the
     * background. A group never mixes an unzip with the download it needs.
     *
     * @param  array<string, mixed>  $plan
     * @return array<string, mixed>
     */
    private function runGroup(Server $server, array $plan, DeletesFiles $deletes, PullsFiles $pulls, DecompressesFiles $unzips): array
    {
        $plan['pending'] = [];

        try {
            foreach ($plan['groups'][$plan['group']] as $step) {
                $location = $this->safePath((string) ($step['location'] ?? $step['file'] ?? ''));

                switch ($step['type']) {
                    case 'remove':
                        $this->quietly(fn () => $deletes->delete($server, '/', [$location]));
                        break;
                    case 'unzip':
                        $into = $this->safePath((string) ($step['location'] ?? '.'));
                        $unzips->decompress($server, $into === '.' ? '/' : "/$into", $this->safePath((string) $step['file']));
                        break;
                    case 'download':
                        $file = $this->safePath((string) $step['file']);
                        $directory = dirname('/'.$file);
                        $this->quietly(fn () => $deletes->delete($server, $directory, [basename($file)]));
                        $pulls->pull($server, (string) $step['url'], $directory, ['filename' => basename($file), 'use_header' => false, 'foreground' => false]);
                        $plan['pending'][] = ['path' => '/'.$file, 'size' => (int) ($step['size'] ?? 0), 'seen' => 0, 'since' => time()];
                        break;
                }
            }
        } catch (DaemonConnectionException $exception) {
            $plan['status'] = 'failed';
            $plan['message'] = $exception->getMessage();
        }

        return $plan;
    }

    /**
     * @param  array<string, mixed>  $plan
     * @return array<string, mixed>
     */
    private function checkDownloads(Server $server, array $plan, ListsDirectories $files): array
    {
        $left = [];
        foreach ($plan['pending'] as $download) {
            $size = $this->fileSize($server, $files, $download['path']);
            $done = $download['size'] > 0 ? $size >= $download['size'] : ($size > 0 && $size === $download['seen']);

            if ($done) {
                continue;
            }

            if ($size > $download['seen']) {
                $download['since'] = time();
            } elseif (time() - $download['since'] > self::STALL_SECONDS) {
                $plan['status'] = 'failed';
                $plan['message'] = __(':file stopped downloading.', ['file' => mb_ltrim($download['path'], '/')]);
            }

            $download['seen'] = $size;
            $left[] = $download;
        }

        $plan['pending'] = $left;

        return $plan;
    }

    private function fileSize(Server $server, ListsDirectories $files, string $path): int
    {
        try {
            foreach ($files->list($server, dirname($path)) as $entry) {
                if (($entry['name'] ?? null) === basename($path)) {
                    return (int) ($entry['size'] ?? 0);
                }
            }
        } catch (DaemonConnectionException) {
            // Not there yet.
        }

        return 0;
    }

    /**
     * Switches the server to an image of the egg with the Java the version needs, when the server
     * uses one of the egg's images and the user may change it.
     *
     * @return array{needed: int|null, image: string|null, changed: bool}
     */
    private function matchJava(Server $server, ?int $java, UpdatesServerDockerImage $images, bool $allowed): array
    {
        $result = ['needed' => $java, 'image' => null, 'changed' => false];
        $egg = $server->egg;
        if ($java === null || $egg === null) {
            return $result;
        }

        $offered = (array) $egg->docker_images;
        $match = null;
        foreach ($offered as $label => $image) {
            if (preg_match('/java[ _:-]?(\d+)/i', $label.' '.$image, $found) === 1 && (int) $found[1] === $java) {
                $match = (string) $image;
                break;
            }
        }

        $result['image'] = $match;
        if ($match !== null && $allowed && $match !== $server->image && in_array($server->image, $offered, true)) {
            $images->update($server, $match);
            $result['changed'] = true;
        }

        return $result;
    }

    private function javaFor(string $type, string $version): ?int
    {
        $versions = (array) ($this->mcjars("/builds/$type", 900)['builds'] ?? []);
        $java = $versions[$version]['java'] ?? null;

        return is_int($java) ? $java : null;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function buildList(string $type, string $version): array
    {
        $data = $this->mcjars("/builds/$type/".rawurlencode($version).'?fields=id,name,experimental,created,changes,jarSize,zipSize,installation', 600);

        return array_values(array_filter((array) ($data['builds'] ?? []), fn (mixed $build): bool => is_array($build) && isset($build['id'])));
    }

    /** The jar the egg's startup command runs. */
    private function jarName(Server $server): string
    {
        foreach ($server->variables()->get() as $variable) {
            if ($variable->env_variable === 'SERVER_JARFILE') {
                $value = mb_trim((string) ($variable->server_value ?? $variable->default_value));
                if ($value !== '' && preg_match('#^[\w.\-/]+\.jar$#', $value) === 1 && ! str_contains($value, '..')) {
                    return mb_ltrim($value, '/');
                }
            }
        }

        return 'server.jar';
    }

    /** A path inside the server; anything that tries to leave it is refused. */
    private function safePath(string $path): string
    {
        $path = mb_trim(str_replace('\\', '/', $path), '/');
        throw_if(str_contains($path, '..') || str_contains($path, "\0"), HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('That is not a valid file name.'));

        return $path === '' ? '.' : $path;
    }

    private function quietly(callable $call): void
    {
        try {
            $call();
        } catch (DaemonConnectionException) {
            // A file that is not there needs no removing.
        }
    }

    private function type(string $type): string
    {
        throw_unless(preg_match('/^[A-Z0-9_]{2,32}$/', $type) === 1, HttpException::class, Response::HTTP_NOT_FOUND);

        return $type;
    }

    private function version(string $version): string
    {
        throw_unless(preg_match('/^[\w.+\-]{1,48}$/', $version) === 1, HttpException::class, Response::HTTP_NOT_FOUND);

        return $version;
    }

    /** Under settings::glass:, so restoring the panel removes it with the theme's other settings. */
    private function installedKey(Server $server): string
    {
        return "settings::glass:core:$server->uuid";
    }

    private function planKey(Server $server): string
    {
        return "minecraft:core-install:$server->uuid";
    }

    /**
     * @param  array<string, mixed>  $plan
     * @return array{object: string, attributes: array<string, mixed>}
     */
    private function progressResponse(array $plan): array
    {
        $total = max(1, count($plan['groups']));
        $downloads = array_map(fn (array $download): array => [
            'file' => mb_ltrim($download['path'], '/'),
            'size' => $download['size'],
            'done' => $download['seen'],
        ], $plan['pending']);

        return [
            'object' => 'minecraft_core_install',
            'attributes' => [
                'status' => $plan['status'],
                'type' => $plan['type'],
                'version' => $plan['version'],
                'build' => $plan['build'],
                'step' => min($plan['group'] + 1, $total),
                'steps' => $total,
                'downloads' => $downloads,
                'message' => $plan['message'],
                'java' => $plan['image'] ?? ['needed' => $plan['java'], 'image' => null, 'changed' => false],
            ],
        ];
    }

    /**
     * @return array<array-key, mixed>
     */
    private function mcjars(string $path, int $cacheSeconds): array
    {
        $key = 'mcjars:'.sha1($path);
        $cached = Cache::get($key);
        if (is_array($cached)) {
            return $cached;
        }

        try {
            $response = Http::timeout(15)->acceptJson()
                ->withUserAgent('pterodactyl-style-zh/'.config('style-zh.version', 'dev').' (Pterodactyl panel theme)')
                ->get(self::API.$path);
        } catch (ConnectionException) {
            throw new HttpException(Response::HTTP_BAD_GATEWAY, __('MCJars could not be reached. Try again in a moment.'));
        }

        throw_if($response->status() === Response::HTTP_NOT_FOUND, NotFoundHttpException::class);
        throw_unless($response->successful() && $response->json('success') === true, HttpException::class, Response::HTTP_BAD_GATEWAY, __('MCJars could not be reached. Try again in a moment.'));

        $data = (array) $response->json();
        Cache::put($key, $data, $cacheSeconds);

        return $data;
    }
}

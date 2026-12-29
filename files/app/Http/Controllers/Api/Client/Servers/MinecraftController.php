<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Pterodactyl\Contracts\Files\ReadsFileContents;
use Pterodactyl\Contracts\Files\WritesFileContents;
use Pterodactyl\Contracts\Servers\SendsServerCommands;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft\KickPlayerRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft\MinecraftStatusRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft\ReadMinecraftFilesRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft\SetWhitelistRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft\UpdatePlayerListRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft\WritePropertiesRequest;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Minecraft\MojangProfiles;
use Pterodactyl\Services\Minecraft\ServerListPing;
use Pterodactyl\Support\Scalar;

/**
 * The Minecraft page of a server: who is online, the whitelist, operators and banned players, and
 * server.properties. While the server runs the lists change through console commands, so the game
 * stays the owner of its files; while it is stopped the files are edited through Wings.
 */
class MinecraftController extends ClientApiController
{
    private const string PROPERTIES = '/server.properties';

    /** Seconds a status answer, "no answer" included, is reused. */
    private const int STATUS_CACHE_SECONDS = 15;

    /** Seconds other requests wait for the request already pinging the same server. */
    private const int STATUS_LOCK_WAIT = 5;

    /** Seconds each address may take to answer a status ping. */
    private const float PING_TIMEOUT = 1.0;

    private const int MAX_LIST_BYTES = 1_048_576;

    private const int MAX_PROPERTIES_BYTES = 262_144;

    /**
     * The game's own commands, named with their minecraft: namespace so a plugin that registers a
     * command of the same name (an Essentials "ban", say) cannot take them over.
     *
     * @var array<string, array{file: string, add: string, remove: string}>
     */
    private const array LISTS = [
        'whitelist' => ['file' => '/whitelist.json', 'add' => 'minecraft:whitelist add', 'remove' => 'minecraft:whitelist remove'],
        'ops' => ['file' => '/ops.json', 'add' => 'minecraft:op', 'remove' => 'minecraft:deop'],
        'banned' => ['file' => '/banned-players.json', 'add' => 'minecraft:ban', 'remove' => 'minecraft:pardon'],
    ];

    /**
     * Player counts, version and MOTD, asked from the server itself over its game port. A list full
     * of servers must not turn into a flood of pings, so every answer is cached briefly.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function status(MinecraftStatusRequest $request, ServerListPing $ping, Server $server): array
    {
        $key = "minecraft:status:$server->uuid";
        $status = Cache::get($key);

        if ($status === null) {
            // One request pings; concurrent ones for the same server wait for its answer.
            $lock = Cache::lock("$key:lock", self::STATUS_LOCK_WAIT * 2);

            try {
                $lock->block(self::STATUS_LOCK_WAIT);

                try {
                    $status = Cache::remember(
                        $key,
                        now()->addSeconds(self::STATUS_CACHE_SECONDS),
                        fn (): array|false => $this->ping($ping, $server) ?? false,
                    );
                } finally {
                    $lock->release();
                }
            } catch (LockTimeoutException) {
                $status = Cache::get($key, false);
            }
        }

        $attributes = ['reachable' => is_array($status)];
        foreach (is_array($status) ? $status : [] as $field => $value) {
            if (is_string($field)) {
                $attributes[$field] = $value;
            }
        }

        return ['object' => 'minecraft_status', 'attributes' => $attributes];
    }

    /**
     * The whitelist, operators and banned players as the server last wrote them.
     *
     * @return array{object: string, attributes: array<string, list<array<string, mixed>>>}
     */
    public function lists(ReadMinecraftFilesRequest $request, ReadsFileContents $files, Server $server): array
    {
        $lists = [];
        foreach (self::LISTS as $key => $list) {
            $lists[$key] = array_map(
                fn (array $row): array => $this->listEntry($key, $row),
                $this->readList($files, $server, $list['file'], strict: false),
            );
        }

        return ['object' => 'minecraft_lists', 'attributes' => $lists];
    }

    public function updateList(
        UpdatePlayerListRequest $request,
        SendsServerCommands $commands,
        ReadsFileContents $files,
        WritesFileContents $writer,
        MojangProfiles $profiles,
        Server $server,
        string $list,
    ): Response {
        abort_unless(isset(self::LISTS[$list]), Response::HTTP_NOT_FOUND);

        $definition = self::LISTS[$list];
        $name = $request->string('name')->toString();
        $adding = $request->string('action')->toString() === 'add';

        if (! $request->usesFiles()) {
            $commands->send($server, ($adding ? $definition['add'] : $definition['remove']).' '.$name);

            return $this->returnNoContent();
        }

        if ($adding && preg_match(MojangProfiles::NAME_PATTERN, $name) !== 1) {
            abort(Response::HTTP_UNPROCESSABLE_ENTITY, __('Bedrock players can only be added while the server is running.'));
        }

        $rows = $this->readList($files, $server, $definition['file'], strict: true);
        $listed = array_filter($rows, fn (array $row): bool => strcasecmp(Scalar::string($row['name'] ?? ''), $name) === 0);

        if (! $adding) {
            if ($listed !== []) {
                $this->writeList($writer, $server, $definition['file'], array_diff_key($rows, $listed));
            }

            return $this->returnNoContent();
        }

        abort_if($listed !== [], Response::HTTP_UNPROCESSABLE_ENTITY, __(':name is already on this list.', ['name' => $name]));

        $properties = $this->parseProperties($this->readFile($files, $server, self::PROPERTIES, self::MAX_PROPERTIES_BYTES) ?? '');
        $online = mb_strtolower(mb_trim($properties['online-mode'] ?? 'true')) !== 'false';
        $profile = $profiles->resolve($name, $online, $request->user()->id);

        match ($profile['status']) {
            MojangProfiles::NOT_FOUND => abort(Response::HTTP_NOT_FOUND, __('There is no Minecraft account named :name.', ['name' => $name])),
            MojangProfiles::THROTTLED => abort(Response::HTTP_TOO_MANY_REQUESTS, __('Too many player lookups. Wait a minute and try again.')),
            MojangProfiles::UNAVAILABLE => abort(Response::HTTP_SERVICE_UNAVAILABLE, __('The player could not be looked up right now. Try again, or add them while the server is running.')),
            default => null,
        };

        $rows[] = $this->newRow($list, $profile['uuid'] ?? '', $profile['name'] ?? '');
        $this->writeList($writer, $server, $definition['file'], $rows);

        return $this->returnNoContent();
    }

    public function kick(KickPlayerRequest $request, SendsServerCommands $commands, Server $server): Response
    {
        $commands->send($server, 'minecraft:kick '.$request->string('name')->toString());

        return $this->returnNoContent();
    }

    public function whitelist(
        SetWhitelistRequest $request,
        SendsServerCommands $commands,
        ReadsFileContents $files,
        WritesFileContents $writer,
        Server $server,
    ): Response {
        $enabled = $request->boolean('enabled');

        if (! $request->usesFiles()) {
            $commands->send($server, 'minecraft:whitelist '.($enabled ? 'on' : 'off'));

            return $this->returnNoContent();
        }

        $text = $this->readFile($files, $server, self::PROPERTIES, self::MAX_PROPERTIES_BYTES);
        abort_if($text === null, Response::HTTP_NOT_FOUND, __('server.properties was not found.'));

        $writer->write($server, self::PROPERTIES, $this->setProperty($text, 'white-list', $enabled ? 'true' : 'false'));

        return $this->returnNoContent();
    }

    /**
     * @return array{object: string, attributes: array{exists: bool, content: string}}
     */
    public function properties(ReadMinecraftFilesRequest $request, ReadsFileContents $files, Server $server): array
    {
        $text = $this->readFile($files, $server, self::PROPERTIES, self::MAX_PROPERTIES_BYTES);

        return [
            'object' => 'minecraft_properties',
            'attributes' => ['exists' => $text !== null, 'content' => $text ?? ''],
        ];
    }

    public function updateProperties(WritePropertiesRequest $request, WritesFileContents $writer, Server $server): Response
    {
        $content = $request->string('content')->toString();
        abort_if(str_contains($content, "\0"), Response::HTTP_UNPROCESSABLE_ENTITY, __('server.properties cannot contain binary data.'));

        $writer->write($server, self::PROPERTIES, $content);

        return $this->returnNoContent();
    }

    /**
     * The panel may reach the game port by another address than players do, so each address of the
     * primary allocation is tried until one answers.
     *
     * @return array<string, mixed>|null
     */
    private function ping(ServerListPing $ping, Server $server): ?array
    {
        $allocation = $server->allocation;
        if ($allocation === null) {
            return null;
        }

        $hosts = [];
        if (! in_array($allocation->ip, ['0.0.0.0', '::', ''], true)) {
            $hosts[] = $allocation->ip;
        }
        if (! empty($allocation->ip_alias)) {
            $hosts[] = $allocation->ip_alias;
        }
        $hosts[] = $server->node->fqdn;

        foreach (array_slice(array_values(array_unique($hosts)), 0, 3) as $host) {
            $result = $ping->query((string) $host, (int) $allocation->port, self::PING_TIMEOUT);
            if ($result !== null) {
                return $result;
            }
        }

        return null;
    }

    /** A file's contents, or null when it does not exist. */
    private function readFile(ReadsFileContents $files, Server $server, string $path, int $maxBytes): ?string
    {
        try {
            return $files->read($server, $path, $maxBytes);
        } catch (DaemonConnectionException $exception) {
            if ($exception->getStatusCode() === Response::HTTP_NOT_FOUND) {
                return null;
            }

            throw $exception;
        }
    }

    /**
     * The rows of a JSON list. A file that does not exist yet is an empty list; one that cannot be
     * parsed is empty when shown, and refused when it would be written back.
     *
     * @return list<array<array-key, mixed>>
     */
    private function readList(ReadsFileContents $files, Server $server, string $path, bool $strict): array
    {
        $text = $this->readFile($files, $server, $path, self::MAX_LIST_BYTES);
        if ($text === null || mb_trim($text) === '') {
            return [];
        }

        $data = json_decode($text, true, 16);
        if (! is_array($data) || ! array_is_list($data)) {
            abort_if($strict, Response::HTTP_UNPROCESSABLE_ENTITY, __(':file could not be read. Fix or delete it and try again.', ['file' => mb_ltrim($path, '/')]));

            return [];
        }

        return array_values(array_filter($data, 'is_array'));
    }

    /**
     * @param  array<int, array<array-key, mixed>>  $rows
     */
    private function writeList(WritesFileContents $writer, Server $server, string $path, array $rows): void
    {
        $writer->write(
            $server,
            $path,
            json_encode(array_values($rows), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n",
        );
    }

    /**
     * @param  array<array-key, mixed>  $row
     * @return array<string, mixed>
     */
    private function listEntry(string $list, array $row): array
    {
        $entry = ['name' => mb_substr(Scalar::string($row['name'] ?? ''), 0, 32), 'uuid' => is_string($row['uuid'] ?? null) ? $row['uuid'] : null];

        return match ($list) {
            'ops' => [...$entry, 'level' => is_numeric($row['level'] ?? null) ? (int) $row['level'] : null],
            'banned' => [
                ...$entry,
                'reason' => is_string($row['reason'] ?? null) ? mb_substr($row['reason'], 0, 256) : null,
                'expires' => is_string($row['expires'] ?? null) ? $row['expires'] : null,
            ],
            default => $entry,
        };
    }

    /**
     * A new row in the shape the server itself writes.
     *
     * @return array<string, mixed>
     */
    private function newRow(string $list, string $uuid, string $name): array
    {
        return match ($list) {
            'ops' => ['uuid' => $uuid, 'name' => $name, 'level' => 4, 'bypassesPlayerLimit' => false],
            'banned' => [
                'uuid' => $uuid,
                'name' => $name,
                'created' => now()->format('Y-m-d H:i:s O'),
                'source' => 'Panel',
                'expires' => 'forever',
                'reason' => 'Banned by an operator.',
            ],
            default => ['uuid' => $uuid, 'name' => $name],
        };
    }

    /**
     * @return array<string, string>
     */
    private function parseProperties(string $text): array
    {
        $properties = [];
        foreach (preg_split('/\r?\n/', $text) ?: [] as $line) {
            if (preg_match('/^\s*[#!]/', $line) === 1 || ! str_contains($line, '=')) {
                continue;
            }
            [$key, $value] = explode('=', $line, 2);
            $properties[mb_trim($key)] = mb_rtrim($value, "\r");
        }

        return $properties;
    }

    /** The file with one key changed, or added when missing; every other line stays as it was. */
    private function setProperty(string $text, string $key, string $value): string
    {
        $pattern = '/^(\s*'.preg_quote($key, '/').'\s*=)[^\r\n]*$/m';
        if (preg_match($pattern, $text) === 1) {
            return preg_replace($pattern, $key.'='.$value, $text, 1) ?? $text;
        }

        return mb_rtrim($text, "\r\n")."\n$key=$value\n";
    }
}

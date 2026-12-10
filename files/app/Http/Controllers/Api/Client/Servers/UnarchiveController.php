<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response as ScribeResponse;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Contracts\Files\ListsDirectories;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Facades\Daemon;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Files\ResolveUnarchiveRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Files\StartUnarchiveRequest;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Daemon\FilesClient;
use Pterodactyl\Support\Scalar;
use Throwable;

/**
 * Unarchiving without silently replacing files. The archive is first extracted into a
 * hidden folder next to it, compared with the folder it belongs in, and only then moved
 * into place. Files that already exist are left alone until the user picks, per file,
 * whether to overwrite it, keep both or skip it. Folders that exist on both sides are
 * merged, so a clash deep inside "plugins/" is asked about on its own.
 */
#[Group('Client API', 'Endpoints authenticated as a panel user using a client API token.')]
#[Subgroup('Server Files', 'Browse, read, mutate, archive, and transfer server files through Wings.')]
class UnarchiveController extends ClientApiController
{
    /** Hidden folder the archive is extracted into; the random part is the token. */
    private const string TEMP_PREFIX = '.unarchive-';

    /** Folders listed while comparing, so a huge archive cannot keep a request busy forever. */
    private const int MAX_LISTINGS = 400;

    /** Entries looked at while comparing. */
    private const int MAX_ENTRIES = 50000;

    /** Clashes that can be asked about at once. */
    private const int MAX_CONFLICTS = ResolveUnarchiveRequest::MAX_CHOICES;

    private const int MOVE_CHUNK = 500;

    /** How long an unarchive may wait for the user's choices before its token stops working. */
    private const int TOKEN_SECONDS = 3600;

    private int $listings = 0;

    private int $entries = 0;

    public function __construct(private readonly ListsDirectories $lister) {}

    /**
     * Extracts the archive and moves it into place straight away when nothing clashes.
     * Otherwise the extracted files wait in the hidden folder and the clashes are returned.
     *
     * @return array{object: string, attributes: array{token: ?string, conflicts: list<array<string, mixed>>}}
     *
     * @throws Throwable
     */
    #[Endpoint('Start unarchive', 'Extracts an archive into a hidden folder and returns the files that already exist, or moves everything into place when nothing clashes.')]
    #[ScribeResponse(['object' => 'unarchive', 'attributes' => ['token' => null, 'conflicts' => []]], description: 'Archive extracted, or the clashes to resolve.')]
    public function start(StartUnarchiveRequest $request, Server $server): array
    {
        set_time_limit(300);

        $root = $this->root($request->input('root'));
        $file = $request->string('file')->toString();
        $temp = self::TEMP_PREFIX.bin2hex(random_bytes(8));
        $files = Daemon::server($server)->files();

        $files->createDirectory($temp, $root);

        try {
            // Wings joins and cleans the path, so "../archive.zip" is the archive next to the folder.
            $files->decompressFile($this->join($root, $temp), '../'.mb_ltrim($file, '/'));

            $plan = $this->plan($server, $root, $temp, null);
            if ($plan['conflicts'] !== []) {
                // Only this user may finish or cancel this unarchive, and only in this folder:
                // the token alone must never let anyone delete some other ".unarchive-" path.
                Cache::put($this->tokenKey($request, $server, $root, $temp), true, self::TOKEN_SECONDS);

                return ['object' => 'unarchive', 'attributes' => ['token' => $temp, 'conflicts' => $plan['conflicts']]];
            }

            $this->apply($files, $root, $plan);
        } catch (Throwable $exception) {
            $this->discard($files, $root, $temp);

            throw $exception;
        }

        $this->discard($files, $root, $temp);
        $this->log($server, $root, $file);

        return ['object' => 'unarchive', 'attributes' => ['token' => null, 'conflicts' => []]];
    }

    /**
     * Moves the waiting files into place using the user's choice for each clash. Clashes
     * that appeared after the question was asked have no choice and are skipped.
     *
     * @throws Throwable
     */
    #[Endpoint('Resolve unarchive', 'Moves the extracted files into place using a choice (overwrite, keep or skip) for each clash.')]
    #[ScribeResponse(status: 204, description: 'Files moved into place.')]
    public function resolve(ResolveUnarchiveRequest $request, Server $server): JsonResponse
    {
        set_time_limit(300);

        $root = $this->root($request->input('root'));
        $temp = $request->string('token')->toString();
        $this->claimToken($request, $server, $root, $temp);
        /** @var array<string, string> $choices */
        $choices = array_column($request->safe()->array('choices'), 'choice', 'path');
        $files = Daemon::server($server)->files();

        try {
            $this->apply($files, $root, $this->plan($server, $root, $temp, $choices));
        } finally {
            $this->discard($files, $root, $temp);
        }

        $this->log($server, $root, $request->input('file'));

        return new JsonResponse([], Response::HTTP_NO_CONTENT);
    }

    /**
     * Throws away the extracted files when the user cancels.
     */
    #[Endpoint('Cancel unarchive', 'Deletes the hidden folder of an unarchive that is waiting for choices.')]
    #[ScribeResponse(status: 204, description: 'Extracted files discarded.')]
    public function cancel(ResolveUnarchiveRequest $request, Server $server): JsonResponse
    {
        $root = $this->root($request->input('root'));
        $temp = $request->string('token')->toString();
        $this->claimToken($request, $server, $root, $temp);

        $this->discard(Daemon::server($server)->files(), $root, $temp);

        return new JsonResponse([], Response::HTTP_NO_CONTENT);
    }

    /**
     * Consumes the token of an unarchive this user started in this folder, so it can be
     * finished or cancelled once; any other hidden folder is refused.
     */
    private function claimToken(Request $request, Server $server, string $root, string $temp): void
    {
        if (Cache::pull($this->tokenKey($request, $server, $root, $temp)) !== true) {
            throw new DisplayException(__('This unarchive is no longer waiting for an answer. Start it again.'));
        }
    }

    private function tokenKey(Request $request, Server $server, string $root, string $temp): string
    {
        return sprintf('unarchive:%d:%s:%s:%s', $server->id, Scalar::string($request->user()?->getAuthIdentifier()), hash('sha256', $root), $temp);
    }

    /**
     * Walks the extracted files next to the existing ones. Returns the clashes, plus the
     * files to delete and the moves to make for the given choices (no choice = skip).
     * Every path is relative to $root.
     *
     * @param  array<string, string>|null  $choices
     * @return array{conflicts: list<array<string, mixed>>, deletes: list<string>, moves: list<array{from: string, to: string}>}
     */
    private function plan(Server $server, string $root, string $temp, ?array $choices): array
    {
        $plan = ['conflicts' => [], 'deletes' => [], 'moves' => []];
        $this->listings = 0;
        $this->entries = 0;
        $this->compare($server, $root, $temp, '', $choices ?? [], $plan);

        return $plan;
    }

    /**
     * @param  array<string, string>  $choices
     * @param  array{conflicts: list<array<string, mixed>>, deletes: list<string>, moves: list<array{from: string, to: string}>}  $plan
     */
    private function compare(Server $server, string $root, string $temp, string $relative, array $choices, array &$plan): void
    {
        $incoming = $this->list($server, $this->join($root, $temp, $relative));
        $existing = [];
        foreach ($this->list($server, $this->join($root, $relative)) as $item) {
            $existing[Scalar::string($item['name'] ?? '')] = $item;
        }

        // Names a "keep both" copy must not take: everything already here or arriving here.
        $taken = array_fill_keys([...array_keys($existing), ...array_map(fn (array $i): string => Scalar::string($i['name'] ?? ''), $incoming)], true);

        foreach ($incoming as $item) {
            $name = Scalar::string($item['name'] ?? '');
            // Wings never lists these, but a name is used as a path below.
            if ($name === '' || $name === '.' || $name === '..' || str_contains($name, '/')) {
                continue;
            }

            $path = $this->join($relative, $name);
            $from = $this->join($temp, $path);
            $current = $existing[$name] ?? null;

            if ($current === null) {
                $plan['moves'][] = ['from' => $from, 'to' => $path];

                continue;
            }

            if ($this->isFolder($item) && $this->isFolder($current)) {
                $this->compare($server, $root, $temp, $path, $choices, $plan);

                continue;
            }

            if (count($plan['conflicts']) >= self::MAX_CONFLICTS) {
                throw new DisplayException(__('This archive has too many files that already exist here to ask about them all. Extract it into an empty folder instead.'));
            }

            // Only a file can replace a file; a folder is never deleted to make room.
            $replaceable = $this->isFile($item) && $this->isFile($current);
            $plan['conflicts'][] = [
                'path' => $path,
                'is_file' => ! $this->isFolder($item),
                'size' => Scalar::int($item['size'] ?? 0),
                'existing_is_file' => ! $this->isFolder($current),
                'existing_size' => Scalar::int($current['size'] ?? 0),
                'can_overwrite' => $replaceable,
            ];

            $choice = $choices[$path] ?? 'skip';
            if ($choice === 'overwrite' && ! $replaceable) {
                $choice = 'keep';
            }

            if ($choice === 'overwrite') {
                $plan['deletes'][] = $path;
                $plan['moves'][] = ['from' => $from, 'to' => $path];
            } elseif ($choice === 'keep') {
                $copy = $this->availableName($name, $taken);
                $taken[$copy] = true;
                $plan['moves'][] = ['from' => $from, 'to' => $this->join($relative, $copy)];
            }
        }
    }

    /**
     * @param  array{deletes: list<string>, moves: list<array{from: string, to: string}>}  $plan
     */
    private function apply(FilesClient $files, string $root, array $plan): void
    {
        // Wings refuses to rename onto an existing file, so replaced files go first.
        foreach (array_chunk($plan['deletes'], self::MOVE_CHUNK) as $deletes) {
            $files->deleteFiles($root, $deletes);
        }

        foreach (array_chunk($plan['moves'], self::MOVE_CHUNK) as $moves) {
            $files->renameFiles($root, $moves);
        }
    }

    private function discard(FilesClient $files, string $root, string $temp): void
    {
        try {
            $files->deleteFiles($root, [$temp]);
        } catch (Throwable) {
            // Nothing to clean up, or Wings is gone; the hidden folder can still be deleted by hand.
        }
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function list(Server $server, string $path): array
    {
        if (++$this->listings > self::MAX_LISTINGS) {
            throw new DisplayException(__('This archive has too many folders that already exist here to compare them all. Extract it into an empty folder instead.'));
        }

        $contents = $this->lister->list($server, $path);
        $this->entries += count($contents);
        if ($this->entries > self::MAX_ENTRIES) {
            throw new DisplayException(__('This archive has too many files to compare with this folder. Extract it into an empty folder instead.'));
        }

        return $contents;
    }

    private function log(Server $server, string $root, mixed $file): void
    {
        Activity::event('server:file.decompress')
            ->subject($server)
            ->property(['directory' => $root, 'files' => is_string($file) ? $file : null])
            ->log();
    }

    /**
     * "server.properties" -> "server (1).properties", keeping ".tar.gz" style endings together.
     *
     * @param  array<string, true>  $taken
     */
    private function availableName(string $name, array $taken): string
    {
        [$base, $extension] = preg_match('/^(.+?)((?:\.tar)?\.[^.]+)$/', $name, $m) === 1 ? [$m[1], $m[2]] : [$name, ''];
        for ($i = 1; ; $i++) {
            $candidate = "{$base} ({$i}){$extension}";
            if (! isset($taken[$candidate])) {
                return $candidate;
            }
        }
    }

    /** @param array<string, mixed> $item */
    private function isFolder(array $item): bool
    {
        return (bool) ($item['directory'] ?? ! ($item['file'] ?? true)) && ! ($item['symlink'] ?? false);
    }

    /** @param array<string, mixed> $item */
    private function isFile(array $item): bool
    {
        return (bool) ($item['file'] ?? true);
    }

    private function root(mixed $root): string
    {
        return '/'.mb_trim(is_string($root) ? $root : '', '/');
    }

    private function join(string ...$parts): string
    {
        $path = implode('/', array_filter(array_map(fn (string $p): string => mb_trim($p, '/'), $parts), fn (string $p): bool => $p !== ''));

        return str_starts_with($parts[0], '/') ? '/'.$path : $path;
    }
}

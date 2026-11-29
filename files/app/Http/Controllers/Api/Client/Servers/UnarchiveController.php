<?php

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Pterodactyl\Models\Server;
use Illuminate\Http\JsonResponse;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Repositories\Wings\DaemonFileRepository;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Files\ResolveUnarchiveRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Files\DecompressFilesRequest;

/**
 * Unarchiving without silently replacing files. The archive is first extracted into a
 * hidden folder next to it, compared with the folder it belongs in, and only then moved
 * into place. Files that already exist are left alone until the user picks, per file,
 * whether to overwrite it, keep both or skip it. Folders that exist on both sides are
 * merged, so a clash deep inside "plugins/" is asked about on its own.
 */
class UnarchiveController extends ClientApiController
{
    /** Hidden folder the archive is extracted into; the random part is the token. */
    private const TEMP_PREFIX = '.unarchive-';

    /** Folders listed while comparing, so a huge archive cannot keep a request busy forever. */
    private const MAX_LISTINGS = 400;

    private int $listings = 0;

    public function __construct(private DaemonFileRepository $fileRepository)
    {
        parent::__construct();
    }

    /**
     * Extracts the archive and moves it into place straight away when nothing clashes.
     * Otherwise the extracted files wait in the hidden folder and the clashes are returned.
     *
     * @throws \Throwable
     */
    public function start(DecompressFilesRequest $request, Server $server): array
    {
        set_time_limit(300);

        $root = $this->root($request->input('root'));
        $file = $request->input('file');
        $temp = self::TEMP_PREFIX . bin2hex(random_bytes(8));
        $repository = $this->fileRepository->setServer($server);

        $repository->createDirectory($temp, $root);

        try {
            // Wings joins and cleans the path, so "../archive.zip" is the archive next to the folder.
            $repository->decompressFile($this->join($root, $temp), '../' . $file);

            $plan = $this->plan($root, $temp, null);
            if (!empty($plan['conflicts'])) {
                return ['object' => 'unarchive', 'attributes' => ['token' => $temp, 'conflicts' => $plan['conflicts']]];
            }

            $this->apply($root, $temp, $plan);
        } catch (\Throwable $exception) {
            $this->discard($root, $temp);

            throw $exception;
        }

        $this->discard($root, $temp);
        $this->log($root, $file);

        return ['object' => 'unarchive', 'attributes' => ['token' => null, 'conflicts' => []]];
    }

    /**
     * Moves the waiting files into place using the user's choice for each clash. Clashes
     * that appeared after the question was asked have no choice and are skipped.
     *
     * @throws \Throwable
     */
    public function resolve(ResolveUnarchiveRequest $request, Server $server): JsonResponse
    {
        set_time_limit(300);

        $root = $this->root($request->input('root'));
        $temp = $request->input('token');
        $choices = array_column((array) $request->input('choices', []), 'choice', 'path');

        $this->fileRepository->setServer($server);

        try {
            $this->apply($root, $temp, $this->plan($root, $temp, $choices));
        } finally {
            $this->discard($root, $temp);
        }

        $this->log($root, $request->input('file'));

        return new JsonResponse([], JsonResponse::HTTP_NO_CONTENT);
    }

    /**
     * Throws away the extracted files when the user cancels.
     */
    public function cancel(ResolveUnarchiveRequest $request, Server $server): JsonResponse
    {
        $this->fileRepository->setServer($server);
        $this->discard($this->root($request->input('root')), $request->input('token'));

        return new JsonResponse([], JsonResponse::HTTP_NO_CONTENT);
    }

    /**
     * Walks the extracted files next to the existing ones. Returns the clashes, plus the
     * files to delete and the moves to make for the given choices (no choice = skip).
     * Every path is relative to $root.
     */
    private function plan(string $root, string $temp, ?array $choices): array
    {
        $plan = ['conflicts' => [], 'deletes' => [], 'moves' => []];
        $this->listings = 0;
        $this->compare($root, $temp, '', $choices ?? [], $plan);

        return $plan;
    }

    private function compare(string $root, string $temp, string $relative, array $choices, array &$plan): void
    {
        $incoming = $this->list($this->join($root, $temp, $relative));
        $existing = [];
        foreach ($this->list($this->join($root, $relative)) as $item) {
            $existing[$item['name']] = $item;
        }

        // Names a "keep both" copy must not take: everything already here or arriving here.
        $taken = array_fill_keys(array_merge(array_keys($existing), array_column($incoming, 'name')), true);

        foreach ($incoming as $item) {
            $name = $item['name'];
            $path = $this->join($relative, $name);
            $from = $this->join($temp, $path);
            $current = $existing[$name] ?? null;

            if (!$current) {
                $plan['moves'][] = ['from' => $from, 'to' => $path];
                continue;
            }

            if ($this->isFolder($item) && $this->isFolder($current)) {
                $this->compare($root, $temp, $path, $choices, $plan);
                continue;
            }

            // Only a file can replace a file; a folder is never deleted to make room.
            $replaceable = $this->isFile($item) && $this->isFile($current);
            $plan['conflicts'][] = [
                'path' => $path,
                'is_file' => !$this->isFolder($item),
                'size' => (int) ($item['size'] ?? 0),
                'existing_is_file' => !$this->isFolder($current),
                'existing_size' => (int) ($current['size'] ?? 0),
                'can_overwrite' => $replaceable,
            ];

            $choice = $choices[$path] ?? 'skip';
            if ($choice === 'overwrite' && !$replaceable) {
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

    private function apply(string $root, string $temp, array $plan): void
    {
        // Wings refuses to rename onto an existing file, so replaced files go first.
        if (!empty($plan['deletes'])) {
            $this->fileRepository->deleteFiles($root, $plan['deletes']);
        }

        foreach (array_chunk($plan['moves'], 500) as $moves) {
            $this->fileRepository->renameFiles($root, $moves);
        }
    }

    private function discard(string $root, string $temp): void
    {
        try {
            $this->fileRepository->deleteFiles($root, [$temp]);
        } catch (\Throwable) {
            // Nothing to clean up, or Wings is gone; the folder can still be deleted by hand.
        }
    }

    private function list(string $path): array
    {
        if (++$this->listings > self::MAX_LISTINGS) {
            throw new DisplayException(__('This archive has too many folders that already exist here to compare them all. Extract it into an empty folder instead.'));
        }

        return $this->fileRepository->getDirectory($path);
    }

    private function log(string $root, ?string $file): void
    {
        Activity::event('server:file.decompress')
            ->property('directory', $root)
            ->property('files', $file)
            ->log();
    }

    /** "server.properties" -> "server (1).properties", keeping ".tar.gz" style endings together. */
    private function availableName(string $name, array $taken): string
    {
        [$base, $extension] = preg_match('/^(.+?)((?:\.tar)?\.[^.]+)$/', $name, $m) ? [$m[1], $m[2]] : [$name, ''];
        for ($i = 1; ; ++$i) {
            $candidate = "$base ($i)$extension";
            if (!isset($taken[$candidate])) {
                return $candidate;
            }
        }
    }

    private function isFolder(array $item): bool
    {
        return (bool) ($item['directory'] ?? !($item['file'] ?? true)) && !($item['symlink'] ?? false);
    }

    private function isFile(array $item): bool
    {
        return (bool) ($item['file'] ?? true);
    }

    private function root(?string $root): string
    {
        return '/' . trim($root ?? '', '/');
    }

    private function join(string ...$parts): string
    {
        $path = implode('/', array_filter(array_map(fn ($p) => trim($p, '/'), $parts), 'strlen'));

        return str_starts_with($parts[0], '/') ? '/' . $path : $path;
    }
}

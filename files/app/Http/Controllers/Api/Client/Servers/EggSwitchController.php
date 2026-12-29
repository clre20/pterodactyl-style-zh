<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Pterodactyl\Contracts\Servers\ChangesServerEgg;
use Pterodactyl\Contracts\Servers\ReinstallsServers;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ChangeEggRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ReadEggsRequest;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\Tag;
use Pterodactyl\Services\Eggs\EggIconService;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Switching a server's core (pterodactyl-style-zh): a user may move their server to any egg
 * that shares a tag with the egg it runs now. An administrator decides which eggs belong
 * together by tagging them, such as one "Minecraft Java" tag on Paper, Purpur, Fabric and Forge.
 */
class EggSwitchController extends ClientApiController
{
    private const int LIMIT = 100;

    /**
     * @return array{object: string, attributes: array{current: array<string, mixed>|null, eggs: list<array<string, mixed>>}}
     */
    public function index(ReadEggsRequest $request, EggIconService $icons, Server $server): array
    {
        $current = $server->egg;

        return [
            'object' => 'switchable_eggs',
            'attributes' => [
                'current' => $current instanceof Egg ? $this->present($current->load('tags'), $icons) : null,
                'eggs' => $this->candidates($server)->map(fn (Egg $egg): array => $this->present($egg, $icons))->values()->all(),
            ],
        ];
    }

    public function update(ChangeEggRequest $request, ChangesServerEgg $eggs, ReinstallsServers $reinstall, Server $server): JsonResponse
    {
        throw_if($server->isSuspended() || ! $server->isInstalled() || $server->transfer !== null, ConflictHttpException::class, __('The core cannot be changed while the server is installing, suspended or being transferred.'));

        $egg = $this->candidates($server)->firstWhere('id', $request->integer('egg_id'))
            ?? throw new NotFoundHttpException(__('This server cannot be moved to that core.'));

        $previous = $server->egg;
        $server = $eggs->change($server, $egg, $request->boolean('keep_variables', true));

        Activity::event('server:startup.egg')
            ->property(['old' => $previous->name ?? '', 'new' => $egg->name])
            ->log();

        if ($request->boolean('reinstall', true) && $server->canBeReinstalled()) {
            $reinstall->reinstall($server);
        }

        return new JsonResponse([], Response::HTTP_NO_CONTENT);
    }

    /**
     * The other eggs that share a tag with the server's egg.
     *
     * @return Collection<int, Egg>
     */
    private function candidates(Server $server): Collection
    {
        $tags = Tag::query()
            ->whereHas('eggs', fn ($query) => $query->whereKey($server->egg_id))
            ->pluck('id');

        if ($tags->isEmpty()) {
            return new Collection;
        }

        return Egg::query()
            ->whereKeyNot($server->egg_id)
            ->whereHas('tags', fn ($query) => $query->whereIn('tags.id', $tags))
            ->with('tags')
            ->orderBy('name')
            ->limit(self::LIMIT)
            ->get();
    }

    /**
     * @return array<string, mixed>
     */
    private function present(Egg $egg, EggIconService $icons): array
    {
        return [
            'id' => $egg->id,
            'name' => $egg->name,
            'description' => $egg->description,
            'icon' => $icons->forEgg($egg),
            'tags' => $egg->tags->map(fn (Tag $tag): array => [
                'name' => $tag->effectiveName(),
                'color' => $tag->effectiveColor(),
            ])->values()->all(),
        ];
    }
}

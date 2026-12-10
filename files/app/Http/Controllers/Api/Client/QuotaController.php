<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client;

use Illuminate\Contracts\Cache\Lock;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Contracts\Servers\CreatesServers;
use Pterodactyl\Contracts\Servers\DeletesServers;
use Pterodactyl\Contracts\Servers\UpdatesServerBuild;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Facades\Daemon;
use Pterodactyl\Models\Allocation;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\EggVariable;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\Tag;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Quotas\Quota;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

/**
 * Self-service servers (pterodactyl-style-zh): users create, resize and delete their own
 * servers within the quota an administrator gave them (see Quota). Every limit is enforced
 * here; the client only shows what is left. Servers are built, resized and deleted through
 * the same actions as the Admin API, so they install and behave like any other server.
 */
class QuotaController extends ClientApiController
{
    /** Seconds a quota lock is held at most, and how long a request waits for one. */
    private const int LOCK_SECONDS = 120;

    private const int LOCK_WAIT = 15;

    /**
     * The user's quota, what they use, and the nodes and eggs they may pick from.
     */
    public function index(Request $request): JsonResponse
    {
        if (! Quota::enabled()) {
            return new JsonResponse(['enabled' => false]);
        }

        $user = $this->user($request);
        $limits = Quota::limits($user);
        $nodes = Quota::nodes($limits['nodes']);
        $eggs = Quota::eggs($limits['eggs']);
        $free = Quota::nodesFree($nodes);

        return new JsonResponse([
            'enabled' => true,
            'limits' => array_intersect_key($limits, array_flip(Quota::RESOURCES)),
            'usage' => Quota::usage($user),
            'minimum' => Quota::MINIMUM,
            'nodes' => $nodes->map(fn (Node $node): array => [
                'id' => $node->id,
                'name' => $node->name,
                'location' => $node->location->long ?: $node->location->short,
                'maintenance' => $node->isUnderMaintenance(),
                'free' => $free[$node->id],
                // The allowed eggs this node runs, as its egg tags decide.
                'eggs' => $eggs->filter(fn (Egg $egg): bool => $node->acceptsEgg($egg))->pluck('id')->values()->all(),
            ])->values()->all(),
            'eggs' => $eggs->map(fn (Egg $egg): array => [
                'id' => $egg->id,
                'name' => $egg->name,
                'description' => (string) $egg->description,
                'tags' => $egg->tags->map(fn (Tag $tag): string => $tag->effectiveName())->values()->all(),
            ])->values()->all(),
        ]);
    }

    /**
     * Create a server within the quota, on an allowed node from an allowed egg.
     */
    public function store(Request $request, CreatesServers $creation): JsonResponse
    {
        $this->assertEnabled();
        $user = $this->user($request);

        $request->validate([
            'name' => ['required', 'string', 'min:1', 'max:191'],
            'egg' => ['required', 'integer', 'min:1'],
            'node' => ['required', 'integer', 'min:1'],
            ...$this->resourceRules(),
        ]);
        $requested = $this->requested($request);
        $name = mb_trim($request->string('name')->toString());
        if ($name === '') {
            throw new DisplayException(__('Enter a name for the server.'));
        }

        $limits = Quota::limits($user);
        if (! in_array($request->integer('egg'), $limits['eggs'], true)) {
            throw new DisplayException(__('This server type is not available to you.'));
        }

        if (! in_array($request->integer('node'), $limits['nodes'], true)) {
            throw new DisplayException(__('This node is not available to you.'));
        }

        $egg = Egg::query()->with(['tags', 'variables'])->find($request->integer('egg'))
            ?? throw new DisplayException(__('This server type is not available to you.'));
        $node = Node::query()->with('eggTags')->find($request->integer('node'))
            ?? throw new DisplayException(__('This node is not available to you.'));

        if ($node->isUnderMaintenance()) {
            throw new DisplayException(__('This node is under maintenance. Pick another node or try again later.'));
        }

        if (! $node->acceptsEgg($egg)) {
            throw new DisplayException(__('This node cannot run this server type. Pick another node.'));
        }

        $image = collect($egg->docker_images)->values()->first();
        if (! is_string($image) || $image === '' || mb_trim((string) $egg->startup) === '') {
            throw new DisplayException(__('This server type is not set up correctly. Please contact an administrator.'));
        }

        // The user lock keeps two of their requests from both passing the quota check; the
        // node lock keeps requests from different users from overfilling the node or picking
        // the same free port. Cache locks are used rather than a database transaction because
        // Wings calls back into the panel for the new server before creation finishes.
        $server = $this->withLock('user:'.$user->id, fn (): Server => $this->withLock('node:'.$node->id, function () use ($creation, $user, $node, $egg, $image, $name, $requested): Server {
            $this->assertWithinQuota(Quota::usage($user), Quota::limits($user), ['servers' => 1, ...$requested]);
            $this->assertNodeHasRoom($node, $requested['memory'], $requested['disk']);

            $allocation = Allocation::query()->unassigned()->onNodes([$node->id])->inRandomOrder()->first()
                ?? throw new DisplayException(__('This node has no free ports left. Pick another node.'));

            return $creation->create([
                'name' => $name,
                'description' => '',
                'owner_id' => $user->id,
                'egg_id' => $egg->id,
                'image' => $image,
                'startup' => $egg->startup,
                'environment' => $egg->variables
                    ->mapWithKeys(fn (EggVariable $variable): array => [$variable->env_variable => $variable->default_value ?? ''])
                    ->all(),
                'memory' => $requested['memory'],
                'swap' => 0,
                'disk' => $requested['disk'],
                'io' => 500,
                'cpu' => $requested['cpu'],
                'threads' => null,
                'oom_disabled' => true,
                'database_limit' => $requested['databases'],
                'allocation_limit' => $requested['allocations'],
                'backup_limit' => $requested['backups'],
                'allocation_id' => $allocation->id,
                'start_on_completion' => false,
                'skip_scripts' => false,
            ]);
        }));

        Log::info('Self-service server created.', ['user_id' => $user->id, 'server_id' => $server->id]);

        return new JsonResponse([
            'uuid' => $server->uuid,
            'identifier' => config('pterodactyl.features.new_server_identifiers') ? $server->identifier : $server->uuidShort,
        ], Response::HTTP_CREATED);
    }

    /**
     * What the Settings page needs to resize or delete this server: whether the user may,
     * the server's resources, and the lowest values its contents allow.
     */
    public function show(Request $request, Server $server): JsonResponse
    {
        $user = $this->user($request);
        $this->assertCanSee($user, $server);

        if (! Quota::enabled() || $user->id !== $server->owner_id) {
            return new JsonResponse(['enabled' => Quota::enabled(), 'owner' => $user->id === $server->owner_id]);
        }

        return new JsonResponse([
            'enabled' => true,
            'owner' => true,
            'name' => $server->name,
            'status' => $server->status,
            'current' => $this->current($server),
            'floor' => $this->floor($server),
            'minimum' => Quota::MINIMUM,
            'limits' => array_intersect_key(Quota::limits($user), array_flip(Quota::RESOURCES)),
            'usage' => Quota::usage($user),
            'free' => Quota::nodeFree($server->node),
        ]);
    }

    /**
     * Change a server's resources. Anything raised must fit in what is left of the quota;
     * lowering is always allowed, so a user over their quota can still scale down.
     */
    public function update(Request $request, UpdatesServerBuild $build, Server $server): JsonResponse
    {
        $user = $this->user($request);
        $this->assertCanSee($user, $server);
        $this->assertEnabled();
        $this->assertCanManage($user, $server, false);

        $request->validate($this->resourceRules());
        $requested = $this->requested($request);

        $server = $this->withLock('user:'.$user->id, fn (): Server => $this->withLock('node:'.$server->node_id, function () use ($build, $user, $server, $requested): Server {
            // Read again under the lock: another request may have changed the server.
            $server = $server->refresh();
            $this->assertCanManage($user, $server, false);

            foreach ($this->floor($server) as $key => $inUse) {
                if ($requested[$key] < $inUse) {
                    throw new DisplayException(__('This server already uses :count :resource. Remove some before lowering the limit.', [
                        'count' => $inUse,
                        'resource' => $this->resourceName($key),
                    ]));
                }
            }

            $current = $this->current($server);
            $raised = array_keys(array_filter($requested, fn (int $value, string $key): bool => $value > $current[$key], ARRAY_FILTER_USE_BOTH));
            if ($raised !== []) {
                $this->assertWithinQuota(Quota::usage($user, $server), Quota::limits($user), $requested, $raised);
            }

            $this->assertNodeHasRoom(
                $server->node,
                max(0, $requested['memory'] - $current['memory']),
                max(0, $requested['disk'] - $current['disk'])
            );

            if ($requested['disk'] < $current['disk']) {
                $this->assertDiskFits($server, $requested['disk']);
            }

            return $build->update($server, [
                'memory' => $requested['memory'],
                'disk' => $requested['disk'],
                'cpu' => $requested['cpu'],
                'database_limit' => $requested['databases'],
                'allocation_limit' => $requested['allocations'],
                'backup_limit' => $requested['backups'],
            ]);
        }));

        Log::info('Self-service server resized.', ['user_id' => $user->id, 'server_id' => $server->id, 'resources' => $requested]);

        return new JsonResponse(['current' => $this->current($server)]);
    }

    /**
     * Delete a server and give its resources back to the quota. The user has to type the
     * server's name to confirm.
     */
    public function destroy(Request $request, DeletesServers $deletion, Server $server): Response
    {
        $user = $this->user($request);
        $this->assertCanSee($user, $server);
        $this->assertEnabled();
        $this->assertCanManage($user, $server, true);

        $request->validate(['name' => ['required', 'string', 'max:191']]);
        if (mb_trim($request->string('name')->toString()) !== mb_trim($server->name)) {
            throw new DisplayException(__('The name you entered does not match the server name.'));
        }

        $this->withLock('user:'.$user->id, function () use ($deletion, $user, $server): void {
            $server->refresh();
            $this->assertCanManage($user, $server, true);
            $deletion->withForce(false)->delete($server);
        });

        Log::info('Self-service server deleted.', ['user_id' => $user->id, 'server_id' => $server->id, 'name' => $server->name]);

        return new Response('', Response::HTTP_NO_CONTENT);
    }

    /**
     * @return array<string, list<string>>
     */
    private function resourceRules(): array
    {
        return [
            'cpu' => ['required', 'integer', 'min:'.Quota::MINIMUM['cpu'], 'max:'.Quota::MAXIMUM],
            'memory' => ['required', 'integer', 'min:'.Quota::MINIMUM['memory'], 'max:'.Quota::MAXIMUM],
            'disk' => ['required', 'integer', 'min:'.Quota::MINIMUM['disk'], 'max:'.Quota::MAXIMUM],
            'databases' => ['required', 'integer', 'min:0', 'max:'.Quota::FEATURE_MAXIMUM],
            'backups' => ['required', 'integer', 'min:0', 'max:'.Quota::FEATURE_MAXIMUM],
            'allocations' => ['required', 'integer', 'min:0', 'max:'.Quota::FEATURE_MAXIMUM],
        ];
    }

    /**
     * @return array<string, int>
     */
    private function requested(Request $request): array
    {
        $requested = [];
        foreach (Quota::SERVER_RESOURCES as $key) {
            $requested[$key] = $request->integer($key);
        }

        return $requested;
    }

    /** @return array<string, int> */
    private function current(Server $server): array
    {
        return [
            'cpu' => (int) $server->cpu,
            'memory' => (int) $server->memory,
            'disk' => (int) $server->disk,
            'databases' => (int) $server->database_limit,
            'backups' => (int) $server->backup_limit,
            'allocations' => (int) $server->allocation_limit,
        ];
    }

    /**
     * The lowest feature limits the server's contents allow: the databases and backups it
     * has, and its ports besides the primary one.
     *
     * @return array<string, int>
     */
    private function floor(Server $server): array
    {
        return [
            'databases' => $server->databases()->count(),
            'backups' => $server->backups()->count(),
            'allocations' => max(0, $server->allocations()->count() - 1),
        ];
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        if (! $user instanceof User) {
            throw new AccessDeniedHttpException;
        }

        return $user;
    }

    private function assertEnabled(): void
    {
        if (! Quota::enabled()) {
            throw new AccessDeniedHttpException(__('Self-service servers are not enabled on this panel.'));
        }
    }

    /**
     * Anyone without access to the server gets a 404, as elsewhere in the client API.
     */
    private function assertCanSee(User $user, Server $server): void
    {
        if ($user->id === $server->owner_id || $user->root_admin) {
            return;
        }

        if (! $server->subusers()->where('user_id', $user->id)->exists()) {
            throw new NotFoundHttpException(trans('exceptions.api.resource_not_found'));
        }
    }

    /**
     * Only the owner may resize or delete, never a subuser or an administrator acting on
     * someone else's server. A server that is installing can't be resized yet, but it can be
     * deleted, as can one whose installation failed, so a broken server never holds on to
     * quota.
     */
    private function assertCanManage(User $user, Server $server, bool $deleting): void
    {
        if ($user->id !== $server->owner_id) {
            throw new AccessDeniedHttpException(__('Only the owner of this server can change its resources.'));
        }

        if ($server->isSuspended()) {
            throw new DisplayException(__('This server is suspended. Please contact an administrator.'));
        }

        if ($server->transfer()->exists()) {
            throw new DisplayException(__('This server is being transferred to another node. Try again when it has finished.'));
        }

        if ($server->node->isUnderMaintenance()) {
            throw new DisplayException(__('This node is under maintenance. Try again later.'));
        }

        if ($server->status === Server::STATUS_RESTORING_BACKUP) {
            throw new DisplayException(__('This server is restoring a backup. Try again when it has finished.'));
        }

        if (! $deleting && $server->status === Server::STATUS_INSTALLING) {
            throw new DisplayException(__('This server is still installing. Try again when it has finished.'));
        }
    }

    /**
     * @param  array<string, int>  $usage
     * @param  array<string, mixed>  $limits
     * @param  array<string, int>  $requested
     * @param  list<string>|null  $only  check just these resources (the ones being raised)
     */
    private function assertWithinQuota(array $usage, array $limits, array $requested, ?array $only = null): void
    {
        foreach ($requested as $key => $amount) {
            if ($only !== null && ! in_array($key, $only, true)) {
                continue;
            }

            $limit = is_int($limits[$key] ?? null) ? $limits[$key] : 0;
            $left = max(0, $limit - ($usage[$key] ?? 0));
            if ($amount > $left) {
                throw new DisplayException(__('Not enough :resource left in your quota: :left available, :amount requested.', [
                    'resource' => $this->resourceName($key),
                    'left' => $left,
                    'amount' => $amount,
                ]));
            }
        }
    }

    private function assertNodeHasRoom(Node $node, int $memory, int $disk): void
    {
        $free = Quota::nodeFree($node);
        if (($free['memory'] !== null && $memory > $free['memory']) || ($free['disk'] !== null && $disk > $free['disk'])) {
            throw new DisplayException(__('This node does not have enough free memory or disk. Pick another node or lower the amount.'));
        }
    }

    /**
     * Never shrink the disk below what the server already stores.
     */
    private function assertDiskFits(Server $server, int $disk): void
    {
        try {
            $details = Daemon::server($server)->details();
        } catch (Throwable $throwable) {
            Log::warning('Could not read disk usage for a quota resize.', ['server_id' => $server->id, 'exception' => $throwable->getMessage()]);

            throw new DisplayException(__('Could not check how much disk this server uses right now. Try again later.'));
        }

        $bytes = $details['utilization']['disk_bytes'] ?? 0;
        $usedMiB = (int) ceil(max(0, (int) $bytes) / 1048576);
        if ($disk < $usedMiB) {
            throw new DisplayException(__('This server already stores :used MiB. The disk cannot be set lower than that.', ['used' => $usedMiB]));
        }
    }

    private function resourceName(string $key): string
    {
        return match ($key) {
            'servers' => __('servers'),
            'cpu' => __('CPU (%)'),
            'memory' => __('memory (MiB)'),
            'disk' => __('disk (MiB)'),
            'databases' => __('databases'),
            'backups' => __('backups'),
            'allocations' => __('extra ports'),
            default => $key,
        };
    }

    /**
     * Run one quota change at a time per key, so requests sent together cannot both pass the
     * checks.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    private function withLock(string $key, callable $callback): mixed
    {
        /** @var Lock $lock */
        $lock = Cache::lock('glass-quota:'.$key, self::LOCK_SECONDS);

        try {
            return $lock->block(self::LOCK_WAIT, $callback);
        } catch (LockTimeoutException) {
            throw new DisplayException(__('Another change to your servers is still in progress. Try again in a moment.'));
        }
    }
}

<?php

namespace Pterodactyl\Http\Controllers\Api\Client;

use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\User;
use Illuminate\Http\Request;
use Pterodactyl\Models\Server;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Cache;
use Pterodactyl\Extensions\Themes\Quota;
use Pterodactyl\Exceptions\DisplayException;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Pterodactyl\Services\Servers\ServerCreationService;
use Pterodactyl\Services\Servers\ServerDeletionService;
use Pterodactyl\Repositories\Wings\DaemonServerRepository;
use Pterodactyl\Services\Servers\BuildModificationService;
use Pterodactyl\Services\Deployment\AllocationSelectionService;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/**
 * Self-service servers: users create, resize and delete their own servers within the
 * quota an administrator gave them (see Quota). Every limit is enforced here; the
 * client only shows what is left.
 */
class QuotaController extends ClientApiController
{
    public function __construct(
        private AllocationSelectionService $allocationSelectionService,
        private BuildModificationService $buildModificationService,
        private DaemonServerRepository $daemonServerRepository,
        private ServerCreationService $creationService,
        private ServerDeletionService $deletionService,
    ) {
        parent::__construct();
    }

    /**
     * The user's quota, what they use, and the nodes and eggs they may pick from.
     */
    public function index(Request $request): JsonResponse
    {
        if (!Quota::enabled()) {
            return new JsonResponse(['enabled' => false]);
        }

        $user = $request->user();
        $limits = Quota::limits($user);

        return new JsonResponse([
            'enabled' => true,
            'limits' => array_intersect_key($limits, array_flip(Quota::RESOURCES)),
            'usage' => Quota::usage($user),
            'minimum' => Quota::MINIMUM,
            'nodes' => Quota::nodesFor($user)->map(fn (Node $node) => [
                'id' => $node->id,
                'name' => $node->name,
                'location' => $node->location->long ?: $node->location->short,
                'maintenance' => $node->isUnderMaintenance(),
                'free' => Quota::nodeFree($node),
            ])->values(),
            'eggs' => Quota::eggsFor($user)->map(fn (Egg $egg) => [
                'id' => $egg->id,
                'name' => $egg->name,
                'nest' => $egg->nest->name,
                'description' => (string) $egg->description,
            ])->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->assertEnabled();

        $data = $request->validate(array_merge([
            'name' => ['required', 'string', 'min:1', 'max:191'],
            'egg' => ['required', 'integer'],
            'node' => ['required', 'integer'],
        ], $this->resourceRules()));

        $limits = Quota::limits($user);
        if (!in_array((int) $data['egg'], $limits['eggs'], true)) {
            throw new DisplayException(__('This server type is not available to you.'));
        }
        if (!in_array((int) $data['node'], $limits['nodes'], true)) {
            throw new DisplayException(__('This node is not available to you.'));
        }

        /** @var Egg $egg */
        $egg = Egg::query()->with('variables')->findOrFail($data['egg']);
        /** @var Node $node */
        $node = Node::query()->findOrFail($data['node']);
        if ($node->isUnderMaintenance()) {
            throw new DisplayException(__('This node is under maintenance. Pick another node or try again later.'));
        }

        $image = collect($egg->docker_images)->values()->first();
        if (empty($image) || empty($egg->startup)) {
            throw new DisplayException(__('This server type is not set up correctly. Please contact an administrator.'));
        }

        $server = $this->withUserLock($user, function () use ($user, $data, $limits, $egg, $node, $image) {
            $this->assertWithinQuota(Quota::usage($user), $limits, array_merge(['servers' => 1], $this->requested($data)));
            $this->assertNodeHasRoom($node, (int) $data['memory'], (int) $data['disk']);

            $allocation = $this->allocationSelectionService->setDedicated(false)
                ->setNodes([$node->id])
                ->setPorts([])
                ->handle();

            return $this->creationService->handle([
                'name' => trim($data['name']),
                'description' => '',
                'owner_id' => $user->id,
                'node_id' => $node->id,
                'allocation_id' => $allocation->id,
                'nest_id' => $egg->nest_id,
                'egg_id' => $egg->id,
                'image' => $image,
                'startup' => $egg->startup,
                'environment' => $egg->variables->mapWithKeys(fn ($v) => [$v->env_variable => $v->default_value ?? ''])->all(),
                'memory' => (int) $data['memory'],
                'swap' => 0,
                'disk' => (int) $data['disk'],
                'io' => 500,
                'cpu' => (int) $data['cpu'],
                'threads' => null,
                'oom_disabled' => true,
                'database_limit' => (int) $data['databases'],
                'allocation_limit' => (int) $data['allocations'],
                'backup_limit' => (int) $data['backups'],
                'start_on_completion' => false,
                'skip_scripts' => false,
            ]);
        });

        Log::info('Self-service server created.', ['user_id' => $user->id, 'server_id' => $server->id]);

        return new JsonResponse([
            'uuid' => $server->uuid,
            'identifier' => config('pterodactyl.features.new_server_identifiers') ? $server->identifier : $server->uuidShort,
        ], 201);
    }

    /**
     * Change a server's resources. Anything raised must fit in what is left of the quota;
     * lowering is always allowed, so a user over their quota can still scale down.
     */
    public function update(Request $request, Server $server): JsonResponse
    {
        $user = $request->user();
        $this->assertEnabled();
        $this->assertCanManage($user, $server, false);

        $data = $request->validate($this->resourceRules());
        $requested = $this->requested($data);

        $minimums = [
            'databases' => $server->databases()->count(),
            'backups' => $server->backups()->count(),
            'allocations' => max(0, $server->allocations()->count() - 1),
        ];
        foreach ($minimums as $key => $inUse) {
            if ($requested[$key] < $inUse) {
                throw new DisplayException(__('This server already uses :count :resource. Remove some before lowering the limit.', [
                    'count' => $inUse,
                    'resource' => __("glass_quota.$key"),
                ]));
            }
        }

        $this->withUserLock($user, function () use ($user, $server, $requested) {
            $current = $this->current($server);
            $raised = array_filter($requested, fn ($value, $key) => $value > $current[$key], ARRAY_FILTER_USE_BOTH);
            if (!empty($raised)) {
                $this->assertWithinQuota(Quota::usage($user, $server), Quota::limits($user), $requested, array_keys($raised));
            }

            $this->assertNodeHasRoom(
                $server->node,
                max(0, $requested['memory'] - $current['memory']),
                max(0, $requested['disk'] - $current['disk'])
            );

            if ($requested['disk'] < $current['disk']) {
                $this->assertDiskFits($server, $requested['disk']);
            }

            $this->buildModificationService->handle($server, [
                'memory' => $requested['memory'],
                'disk' => $requested['disk'],
                'cpu' => $requested['cpu'],
                'swap' => $server->swap,
                'io' => $server->io,
                'threads' => $server->threads,
                'oom_disabled' => $server->oom_disabled,
                'allocation_id' => $server->allocation_id,
                'database_limit' => $requested['databases'],
                'allocation_limit' => $requested['allocations'],
                'backup_limit' => $requested['backups'],
            ]);
        });

        Log::info('Self-service server resized.', ['user_id' => $user->id, 'server_id' => $server->id, 'resources' => $requested]);

        return new JsonResponse(['limits' => $this->current($server->refresh())]);
    }

    /**
     * Delete a server and give its resources back to the quota. The user has to type the
     * server's name to confirm.
     */
    public function destroy(Request $request, Server $server): JsonResponse
    {
        $user = $request->user();
        $this->assertEnabled();
        $this->assertCanManage($user, $server, true);

        $request->validate(['name' => ['required', 'string']]);
        if (trim((string) $request->input('name')) !== trim($server->name)) {
            throw new DisplayException(__('The name you entered does not match the server name.'));
        }

        $this->deletionService->handle($server);
        Log::info('Self-service server deleted.', ['user_id' => $user->id, 'server_id' => $server->id, 'name' => $server->name]);

        return new JsonResponse([], 204);
    }

    private function resourceRules(): array
    {
        return [
            'cpu' => ['required', 'integer', 'min:' . Quota::MINIMUM['cpu'], 'max:' . Quota::MAXIMUM],
            'memory' => ['required', 'integer', 'min:' . Quota::MINIMUM['memory'], 'max:' . Quota::MAXIMUM],
            'disk' => ['required', 'integer', 'min:' . Quota::MINIMUM['disk'], 'max:' . Quota::MAXIMUM],
            'databases' => ['required', 'integer', 'min:0', 'max:1000'],
            'backups' => ['required', 'integer', 'min:0', 'max:1000'],
            'allocations' => ['required', 'integer', 'min:0', 'max:1000'],
        ];
    }

    private function requested(array $data): array
    {
        return [
            'cpu' => (int) $data['cpu'],
            'memory' => (int) $data['memory'],
            'disk' => (int) $data['disk'],
            'databases' => (int) $data['databases'],
            'backups' => (int) $data['backups'],
            'allocations' => (int) $data['allocations'],
        ];
    }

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

    private function assertEnabled(): void
    {
        if (!Quota::enabled()) {
            throw new AccessDeniedHttpException(__('Self-service servers are not enabled on this panel.'));
        }
    }

    /**
     * Only the owner may resize or delete, never a subuser or an administrator acting on
     * someone else's server; anyone without access to the server gets a 404 as elsewhere in
     * the API. A server that is installing can't be resized yet, but it can be deleted, as
     * can one whose installation failed, so a broken server never holds on to quota.
     */
    private function assertCanManage(User $user, Server $server, bool $deleting): void
    {
        if ($user->id !== $server->owner_id) {
            if ($user->root_admin || $server->subusers()->where('user_id', $user->id)->exists()) {
                throw new AccessDeniedHttpException(__('Only the owner of this server can change its resources.'));
            }

            throw new NotFoundHttpException(trans('exceptions.api.resource_not_found'));
        }
        if ($server->isSuspended()) {
            throw new DisplayException(__('This server is suspended. Please contact an administrator.'));
        }
        if (!is_null($server->transfer)) {
            throw new DisplayException(__('This server is being transferred to another node. Try again when it has finished.'));
        }
        if ($server->node->isUnderMaintenance()) {
            throw new DisplayException(__('This node is under maintenance. Try again later.'));
        }
        if ($server->status === Server::STATUS_RESTORING_BACKUP) {
            throw new DisplayException(__('This server is restoring a backup. Try again when it has finished.'));
        }
        if (!$deleting && $server->status === Server::STATUS_INSTALLING) {
            throw new DisplayException(__('This server is still installing. Try again when it has finished.'));
        }
    }

    /**
     * @param string[]|null $only check just these resources (the ones being raised)
     */
    private function assertWithinQuota(array $usage, array $limits, array $requested, ?array $only = null): void
    {
        foreach ($requested as $key => $amount) {
            if (!is_null($only) && !in_array($key, $only, true)) {
                continue;
            }

            $left = max(0, $limits[$key] - $usage[$key]);
            if ($amount > $left) {
                throw new DisplayException(__('Not enough :resource left in your quota: :left available, :amount requested.', [
                    'resource' => __("glass_quota.$key"),
                    'left' => $left,
                    'amount' => $amount,
                ]));
            }
        }
    }

    private function assertNodeHasRoom(Node $node, int $memory, int $disk): void
    {
        $free = Quota::nodeFree($node);
        if ((!is_null($free['memory']) && $memory > $free['memory']) || (!is_null($free['disk']) && $disk > $free['disk'])) {
            throw new DisplayException(__('This node does not have enough free memory or disk. Pick another node or lower the amount.'));
        }
    }

    /**
     * Never shrink the disk below what the server already stores.
     */
    private function assertDiskFits(Server $server, int $disk): void
    {
        try {
            $details = $this->daemonServerRepository->setServer($server)->getDetails();
        } catch (DaemonConnectionException) {
            throw new DisplayException(__('Could not check how much disk this server uses right now. Try again later.'));
        }

        $usedMiB = (int) ceil(((int) ($details['utilization']['disk_bytes'] ?? 0)) / 1048576);
        if ($disk < $usedMiB) {
            throw new DisplayException(__('This server already stores :used MiB. The disk cannot be set lower than that.', ['used' => $usedMiB]));
        }
    }

    /**
     * Run one quota change at a time per user, so two requests sent together cannot both
     * pass the quota check. A cache lock is used rather than a database lock because
     * creating a server has Wings call back into the panel before the request finishes.
     */
    private function withUserLock(User $user, callable $callback): mixed
    {
        $lock = Cache::lock('glass-quota:' . $user->id, 120);

        try {
            return $lock->block(15, $callback);
        } catch (LockTimeoutException) {
            throw new DisplayException(__('Another change to your servers is still in progress. Try again in a moment.'));
        }
    }
}

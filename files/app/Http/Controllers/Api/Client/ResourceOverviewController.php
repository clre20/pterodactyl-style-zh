<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Pterodactyl\Contracts\Servers\ReadsServerState;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;
use Pterodactyl\Exceptions\Http\Server\ServerStateConflictException;
use Pterodactyl\Models\Server;
use Throwable;

/**
 * Live usage of several servers in one request, for the dashboard's trend lines.
 *
 * The dashboard asks for every server on the page at once instead of opening one request per
 * server. Each reading goes through ReadsServerState, so it shares the per-server cache with the
 * single server resources endpoint, and the whole answer is kept for a few seconds per user.
 */
class ResourceOverviewController extends ClientApiController
{
    /** Servers one request may ask for; the dashboard shows at most 50 per page. */
    private const int MAX_SERVERS = 50;

    private const int CACHE_SECONDS = 10;

    /** A node that could not be reached is skipped for this long, so a poll never waits on it twice. */
    private const int NODE_DOWN_SECONDS = 15;

    public function __invoke(Request $request, ReadsServerState $state): JsonResponse
    {
        $user = $this->authenticatedUser($request);

        $uuids = collect((array) $request->query('uuids', []))
            ->filter(fn ($uuid): bool => is_string($uuid) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iD', $uuid) === 1)
            ->map(fn (string $uuid): string => mb_strtolower($uuid))
            ->unique()
            ->sort()
            ->take(self::MAX_SERVERS)
            ->values()
            ->all();

        if ($uuids === []) {
            return new JsonResponse(['data' => (object) []]);
        }

        $key = sprintf('client-tools:resources:%d:%s', $user->id, hash('sha256', implode(',', $uuids)));

        $data = Cache::remember($key, now()->addSeconds(self::CACHE_SECONDS), function () use ($user, $uuids, $state): array {
            $query = Server::query()->with(['node', 'transfer'])->whereIn('servers.uuid', $uuids);

            // Root admins may read any server, as on the single server endpoint; everyone else
            // only the servers they own or are a subuser of.
            if (! $user->root_admin) {
                $query->whereIn('servers.id', $user->accessibleServers()->pluck('id')->all());
            }

            $result = [];
            foreach ($query->limit(self::MAX_SERVERS)->get() as $server) {
                $reading = $this->read($server, $state);
                if ($reading !== null) {
                    $result[$server->uuid] = $reading;
                }
            }

            return $result;
        });

        return new JsonResponse(['data' => (object) $data]);
    }

    /**
     * The server's usage in the shape of the stats resource, or null when there is nothing to
     * report: the server is suspended, installing, transferring or restoring, or Wings is down.
     *
     * @return array<string, mixed>|null
     */
    private function read(Server $server, ReadsServerState $state): ?array
    {
        try {
            $server->validateCurrentState();
        } catch (ServerStateConflictException) {
            return null;
        }

        $nodeDown = "client-tools:node-down:$server->node_id";
        if (Cache::has($nodeDown)) {
            return null;
        }

        try {
            $reading = $state->read($server);
        } catch (Throwable $exception) {
            // Only a node that cannot be reached at all is skipped; an error about one server
            // (a 4xx from Wings, a malformed answer) must not hide the node's other servers.
            if ($this->unreachable($exception)) {
                Cache::put($nodeDown, true, now()->addSeconds(self::NODE_DOWN_SECONDS));
            }

            return null;
        }

        return [
            'current_state' => $reading->state,
            'is_suspended' => $reading->isSuspended,
            'resources' => [
                'memory_bytes' => $reading->memoryBytes,
                'cpu_absolute' => $reading->cpuAbsolute,
                'disk_bytes' => $reading->diskBytes,
                'network_rx_bytes' => $reading->networkRxBytes,
                'network_tx_bytes' => $reading->networkTxBytes,
                'uptime' => $reading->uptime,
            ],
        ];
    }

    private function unreachable(Throwable $exception): bool
    {
        return $exception instanceof ConnectionException
            || ($exception instanceof DaemonConnectionException && $exception->getPrevious() instanceof ConnectionException);
    }
}

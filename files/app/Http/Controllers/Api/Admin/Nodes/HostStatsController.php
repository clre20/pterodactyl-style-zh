<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Nodes;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response as ScribeResponse;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Nodes\GetHostStatsRequest;
use Pterodactyl\Models\Node;
use Pterodactyl\Services\Nodes\HostStatsStore;

#[Group('Admin API', 'Root administrator endpoints for managing panel configuration and resources.')]
#[Subgroup('Nodes', 'Create, update, retrieve, and delete Wings nodes.')]
class HostStatsController extends AdminApiController
{
    private const array HOST_STATS_EXAMPLE = [
        'cpu' => ['model' => 'AMD Ryzen 9 7950X 16-Core Processor', 'average' => 23.4, 'cores' => [12.5, 40.1, 3.0, 38.2]],
        'memory' => ['used_bytes' => 3221225472, 'total_bytes' => 8589934592],
        'disk' => ['used_bytes' => 53687091200, 'total_bytes' => 214748364800],
        'temperature' => 54.0,
        'load' => [0.42, 0.51, 0.6],
        'uptime' => 864000,
        'received_at' => '2026-12-20T10:00:00+00:00',
    ];

    /**
     * Return the node's latest host reading.
     */
    #[Endpoint('Get node host stats', 'Returns the latest host reading (CPU per core, memory, disk, temperature, load and uptime) pushed by the host stats agent beside Wings, or null when no reading arrived within the last minute.')]
    #[ScribeResponse(['data' => self::HOST_STATS_EXAMPLE], description: 'Host stats returned; `data` is null when the agent is not installed or the node is offline.')]
    public function __invoke(GetHostStatsRequest $request, Node $node, HostStatsStore $store): JsonResponse
    {
        return new JsonResponse(['data' => $store->fresh($node->id)]);
    }
}

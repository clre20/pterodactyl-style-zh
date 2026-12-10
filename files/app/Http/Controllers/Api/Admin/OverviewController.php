<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response as ScribeResponse;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Http\Requests\Api\Admin\GetOverviewRequest;
use Pterodactyl\Services\Admin\AdminOverviewService;

#[Group('Admin API', 'Root administrator endpoints for managing panel configuration and resources.')]
#[Subgroup('System', 'Endpoints for system metadata and global admin utilities.')]
class OverviewController extends AdminApiController
{
    private const array OVERVIEW_EXAMPLE = [
        'counts' => ['servers' => 12, 'suspended_servers' => 1, 'nodes' => 2, 'locations' => 1, 'users' => 30, 'admins' => 2, 'eggs' => 18],
        'nodes' => [[
            'id' => 1,
            'name' => 'node-1',
            'maintenance' => false,
            'online' => true,
            'servers' => 6,
            'running' => 4,
            'limits' => ['memory' => 32768, 'memory_overallocate' => 0, 'disk' => 512000, 'disk_overallocate' => 0],
            'allocated' => ['memory' => 16384, 'disk' => 102400, 'cpu' => 600, 'unlimited_cpu' => 0],
            'usage' => ['cpu' => 135.2, 'memory_bytes' => 8589934592, 'disk_bytes' => 21474836480],
        ]],
        'generated_at' => '2026-12-10T00:00:00+00:00',
    ];

    /**
     * Return the admin overview snapshot.
     */
    #[Endpoint('Get admin overview', 'Returns resource counts and a live per-node usage snapshot (cached for 30 seconds).')]
    #[ScribeResponse(self::OVERVIEW_EXAMPLE, description: 'Overview returned.')]
    public function __invoke(GetOverviewRequest $request, AdminOverviewService $overview): JsonResponse
    {
        return new JsonResponse($overview->snapshot());
    }
}

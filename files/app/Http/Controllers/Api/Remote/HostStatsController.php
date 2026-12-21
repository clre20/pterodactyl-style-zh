<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Remote;

use Illuminate\Http\Response;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Api\Remote\HostStatsRequest;
use Pterodactyl\Services\Nodes\HostStatsStore;

/**
 * Receives the host reading of the node the daemon token belongs to. The node is never
 * taken from the payload, so a node can only report for itself; the reading replaces the
 * node's single cache entry, and nothing is written to the database.
 */
class HostStatsController extends Controller
{
    public function __invoke(HostStatsRequest $request, HostStatsStore $store): Response
    {
        $store->put($request->node(), $request->validated());

        return response()->noContent();
    }
}

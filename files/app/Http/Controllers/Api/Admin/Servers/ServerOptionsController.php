<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Servers;

use Illuminate\Http\JsonResponse;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Servers\GetServerRequest;
use Pterodactyl\Http\Requests\Api\Admin\Servers\ServerWriteRequest;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Servers\ServerOptions;

/**
 * Admin → Servers → (server) → Startup: whether the server's users may write their own startup
 * command (pterodactyl-style-zh).
 */
class ServerOptionsController extends AdminApiController
{
    public function show(GetServerRequest $request, Server $server): JsonResponse
    {
        return new JsonResponse(['custom_startup' => ServerOptions::customStartupAllowed($server)]);
    }

    public function update(ServerWriteRequest $request, Server $server): JsonResponse
    {
        $request->validate(['custom_startup' => ['required', 'boolean']]);
        $allowed = $request->boolean('custom_startup');

        ServerOptions::setCustomStartupAllowed($server, $allowed);
        Activity::event('server:startup.custom-'.($allowed ? 'allow' : 'deny'))->subject($server)->log();

        return new JsonResponse(['custom_startup' => $allowed]);
    }
}

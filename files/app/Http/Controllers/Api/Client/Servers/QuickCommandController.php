<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ConsoleRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\UpdateQuickCommandsRequest;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Servers\ServerOptions;

/**
 * The quick commands of a server's console (pterodactyl-style-zh). They are stored with the
 * server, so everyone who can use its console sees the same buttons on every device.
 */
class QuickCommandController extends ClientApiController
{
    /**
     * @return array{object: string, attributes: array{commands: list<array{label: string, command: string, confirm: bool}>}}
     */
    public function index(ConsoleRequest $request, Server $server): array
    {
        return $this->response(ServerOptions::quickCommands($server));
    }

    /**
     * @return array{object: string, attributes: array{commands: list<array{label: string, command: string, confirm: bool}>}}
     */
    public function update(UpdateQuickCommandsRequest $request, Server $server): array
    {
        $input = $request->input('commands');
        $commands = ServerOptions::setQuickCommands($server, is_array($input) ? $input : []);

        Activity::event('server:console.quick-commands')->property('count', count($commands))->log();

        return $this->response($commands);
    }

    /**
     * @param  list<array{label: string, command: string, confirm: bool}>  $commands
     * @return array{object: string, attributes: array{commands: list<array{label: string, command: string, confirm: bool}>}}
     */
    private function response(array $commands): array
    {
        return ['object' => 'quick_commands', 'attributes' => ['commands' => $commands]];
    }
}

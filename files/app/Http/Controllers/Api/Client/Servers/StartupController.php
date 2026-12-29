<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response as ScribeResponse;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Contracts\Servers\UpdatesServerVariable;
use Pterodactyl\Extensions\Scribe\Attributes\ResponseFromResource;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\UpdateStartupCommandRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Startup\GetStartupRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Startup\UpdateStartupVariableRequest;
use Pterodactyl\Http\Resources\Api\ApiResourceCollection;
use Pterodactyl\Http\Resources\Api\Client\EggVariableResource;
use Pterodactyl\Models\EggVariable;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Servers\ServerOptions;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use UnexpectedValueException;

#[Group('Client API', 'Endpoints authenticated as a panel user using a client API token.')]
#[Subgroup('Server Startup', 'View startup command data and update editable startup variables for an accessible server.')]
class StartupController extends ClientApiController
{
    private const array BAD_REQUEST_ERROR = [
        'errors' => [
            [
                'code' => 'BadRequestHttpException',
                'status' => '400',
                'detail' => 'The environment variable you are trying to edit is read-only.',
            ],
        ],
    ];

    /**
     * Returns the startup information for the server including all the variables.
     */
    #[Endpoint('Get startup configuration', 'Returns the rendered startup command, available Docker images, raw startup command, and user-visible variables for the server.')]
    #[ResponseFromResource(EggVariableResource::class, EggVariable::class, description: 'Startup configuration returned.', collection: true, factoryStates: ['viewable', 'editable'], resourceKey: 'egg_variable', meta: ['startup_command' => 'java -Xms128M -Xmx1024M -jar paper.jar', 'docker_images' => ['Java 23' => 'ghcr.io/pterodactyl/yolks:java_23'], 'raw_startup_command' => 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}'])]
    public function index(GetStartupRequest $request, Server $server): ApiResourceCollection
    {
        $startup = $server->startupCommand();
        $egg = $server->egg ?? throw new UnexpectedValueException('The server does not have an egg relationship.');

        return EggVariableResource::collection($server->variables()->where('user_viewable', true)->get())->withMeta([
            'startup_command' => $startup,
            'docker_images' => $egg->docker_images,
            'raw_startup_command' => $server->startup,
            'custom_startup' => $this->customStartup($server),
        ]);
    }

    /**
     * Writes the server's own startup command (pterodactyl-style-zh), which an administrator
     * allows per server. Null or an empty command puts the egg's default back. Wings reads the
     * command when the server next starts.
     *
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function command(UpdateStartupCommandRequest $request, Server $server): array
    {
        throw_unless(ServerOptions::customStartupAllowed($server), AccessDeniedHttpException::class, __('An administrator has not allowed a custom startup command on this server.'));

        $egg = $server->egg ?? throw new UnexpectedValueException('The server does not have an egg relationship.');
        $startup = mb_trim(str_replace(["\r\n", "\r"], "\n", $request->string('startup')->toString()));
        $startup = $startup === '' ? (string) $egg->startup : $startup;

        throw_if(str_contains($startup, "\0"), BadRequestHttpException::class, __('The startup command cannot contain binary data.'));

        $previous = $server->startup;
        $server->forceFill(['startup' => $startup])->save();

        Activity::event('server:startup.command')
            ->property(['old' => $previous, 'new' => $startup])
            ->log();

        return [
            'object' => 'startup_command',
            'attributes' => [
                'startup_command' => $server->startupCommand(),
                'raw_startup_command' => $server->startup,
                'custom_startup' => $this->customStartup($server),
            ],
        ];
    }

    /**
     * Updates a single variable for a server.
     */
    #[Endpoint('Update startup variable', 'Updates one editable startup variable for the server and returns the updated rendered startup command.')]
    #[ResponseFromResource(EggVariableResource::class, EggVariable::class, description: 'Startup variable updated.', factoryStates: ['viewable', 'editable'], resourceKey: 'egg_variable', meta: ['startup_command' => 'java -Xms128M -Xmx1024M -jar paper.jar', 'raw_startup_command' => 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}'])]
    #[ScribeResponse(self::BAD_REQUEST_ERROR, status: 400, description: 'The variable does not exist, is hidden, or is read-only.')]
    public function update(UpdateStartupVariableRequest $request, UpdatesServerVariable $variables, Server $server): EggVariableResource
    {
        $variable = $request->variable();
        throw_if(! $variable instanceof EggVariable || ! $variable->user_viewable, BadRequestHttpException::class, __('The environment variable you are trying to edit does not exist.'));

        throw_unless($variable->user_editable, BadRequestHttpException::class, __('The environment variable you are trying to edit is read-only.'));

        $value = $request->filled('value') ? $request->string('value')->toString() : null;

        $variables->update($server, $variable->id, $value ?? '');

        $variable->server_value = $value;

        $startup = $server->startupCommand();

        return EggVariableResource::make($variable)->withMeta([
            'startup_command' => $startup,
            'raw_startup_command' => $server->startup,
        ]);
    }

    /**
     * Whether the server's users may write their own startup command, the egg's command to go
     * back to, and the values the panel fills in for its own variables.
     *
     * @return array{allowed: bool, default: string, is_default: bool, builtins: list<array{name: string, value: string}>}
     */
    private function customStartup(Server $server): array
    {
        $server->loadMissing('allocation');
        $default = (string) ($server->egg->startup ?? '');

        return [
            'allowed' => ServerOptions::customStartupAllowed($server),
            'default' => $default,
            'is_default' => $server->startup === $default,
            'builtins' => [
                ['name' => 'SERVER_MEMORY', 'value' => (string) $server->memory],
                ['name' => 'SERVER_IP', 'value' => (string) ($server->allocation->ip ?? '')],
                ['name' => 'SERVER_PORT', 'value' => (string) ($server->allocation->port ?? '')],
            ],
        ];
    }
}

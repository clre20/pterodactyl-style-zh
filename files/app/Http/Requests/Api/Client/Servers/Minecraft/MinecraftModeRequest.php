<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft;

use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ChecksThemePermissions;
use Pterodactyl\Models\Server;

/**
 * A change that is a console command while the server runs (`mode: console`) and an edit of the
 * server's files while it is stopped (`mode: files`), each needing the permissions of that route.
 */
abstract class MinecraftModeRequest extends ClientApiRequest
{
    use ChecksThemePermissions;

    public const string CONSOLE = 'console';

    public const string FILES = 'files';

    public function authorize(): bool
    {
        $server = $this->parameter('server', Server::class);
        $user = $this->user();

        // pterodactyl-style-zh: changing the lists also needs minecraft.players.
        if (! $this->holdsAny('minecraft.players')) {
            return false;
        }

        if ($this->input('mode') === self::FILES) {
            return $user->can(Permissions::FileReadContent->value, $server)
                && $user->can(Permissions::FileUpdate->value, $server);
        }

        return $user->can(Permissions::ControlConsole->value, $server);
    }

    public function usesFiles(): bool
    {
        return $this->input('mode') === self::FILES;
    }

    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'mode' => ['required', 'string', 'in:'.self::CONSOLE.','.self::FILES],
        ];
    }
}

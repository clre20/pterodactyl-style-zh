<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

use Pterodactyl\Models\Server;

/** For the core Minecraft requests: the theme's Minecraft permission they also need. */
trait ChecksThemePermissions
{
    /** Whether the user holds at least one of these on the server. */
    protected function holdsAny(string ...$permissions): bool
    {
        $server = $this->parameter('server', Server::class);

        foreach ($permissions as $permission) {
            if ($this->user()->can($permission, $server)) {
                return true;
            }
        }

        return false;
    }
}

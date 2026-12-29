<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

use Pterodactyl\Contracts\Http\ClientPermissionsRequest;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;
use Pterodactyl\Models\Server;

/**
 * A request to one of pterodactyl-style-zh's server tools. Each needs every permission in
 * permissions(): the core permission it builds on, such as database.view_password, and the
 * theme's own one, such as tools.database-browse. Owners and administrators hold them all.
 */
abstract class GlassRequest extends ClientApiRequest implements ClientPermissionsRequest
{
    /** @return non-empty-list<string> */
    abstract public function permissions(): array;

    public function permission(): string
    {
        return $this->permissions()[0];
    }

    public function authorize(): bool
    {
        $server = $this->parameter('server', Server::class);

        foreach ($this->permissions() as $permission) {
            if (! $this->user()->can($permission, $server)) {
                return false;
            }
        }

        return true;
    }
}

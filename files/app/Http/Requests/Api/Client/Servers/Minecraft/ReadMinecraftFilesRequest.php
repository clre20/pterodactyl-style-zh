<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft;

use Pterodactyl\Contracts\Http\ClientPermissionsRequest;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ChecksThemePermissions;

/** Reads the player lists and server.properties. */
class ReadMinecraftFilesRequest extends ClientApiRequest implements ClientPermissionsRequest
{
    use ChecksThemePermissions;

    /** Reading the lists or server.properties also needs one of the Minecraft permissions that show them (pterodactyl-style-zh). */
    public function authorize(): bool
    {
        return parent::authorize() && $this->holdsAny('minecraft.players', 'minecraft.settings', 'minecraft.motd');
    }

    public function permission(): string
    {
        return Permissions::FileReadContent->value;
    }
}

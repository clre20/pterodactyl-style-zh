<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Reads the server icon for the MOTD designer's preview. */
class ReadMotdRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['file.read-content', 'minecraft.motd'];
    }
}

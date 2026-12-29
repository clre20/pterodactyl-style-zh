<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Lists game versions and server cores. */
class ReadVersionsRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['minecraft.version'];
    }
}

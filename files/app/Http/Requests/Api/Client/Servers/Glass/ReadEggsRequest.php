<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Lists the eggs the server may move to. */
class ReadEggsRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['startup.read', 'tools.switch-core'];
    }
}

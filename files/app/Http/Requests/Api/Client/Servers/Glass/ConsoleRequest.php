<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Reads the quick commands. */
class ConsoleRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['control.console'];
    }
}

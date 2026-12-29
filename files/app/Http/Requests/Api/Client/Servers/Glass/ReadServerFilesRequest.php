<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Reads the server's logs and crash reports for the crash analysis. */
class ReadServerFilesRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['file.read-content', 'minecraft.crash'];
    }
}

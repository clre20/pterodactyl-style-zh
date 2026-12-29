<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Turns a mod or plugin on or off, deletes or installs one; the controller checks file.create and file.delete for those. */
class ManageServerFilesRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['file.update', 'minecraft.addons'];
    }
}

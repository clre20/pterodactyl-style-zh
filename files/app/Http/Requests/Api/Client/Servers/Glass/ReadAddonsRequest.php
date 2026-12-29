<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Lists the mods or plugins, and searches Modrinth and CurseForge. */
class ReadAddonsRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['file.read-content', 'minecraft.addons'];
    }
}

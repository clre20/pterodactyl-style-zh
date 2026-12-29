<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Settings;

use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;

/** Admin → Settings → Integrations (pterodactyl-style-zh): the CurseForge API key. */
class UpdateIntegrationsRequest extends AdminApiRequest
{
    public function permissions(): array
    {
        return [Permissions::AdminSettingsUpdate];
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['curseforge_key' => ['present', 'nullable', 'string', 'max:200']];
    }
}

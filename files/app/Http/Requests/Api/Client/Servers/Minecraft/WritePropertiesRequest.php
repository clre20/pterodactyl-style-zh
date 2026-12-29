<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft;

use Pterodactyl\Contracts\Http\ClientPermissionsRequest;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ChecksThemePermissions;

/** Replaces server.properties. */
class WritePropertiesRequest extends ClientApiRequest implements ClientPermissionsRequest
{
    use ChecksThemePermissions;

    /** Saving server.properties also needs minecraft.settings, or minecraft.motd for the MOTD designer (pterodactyl-style-zh). */
    public function authorize(): bool
    {
        return parent::authorize() && $this->holdsAny('minecraft.settings', 'minecraft.motd');
    }

    public function permission(): string
    {
        return Permissions::FileUpdate->value;
    }

    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'content' => ['present', 'nullable', 'string', 'max:65536'],
        ];
    }
}

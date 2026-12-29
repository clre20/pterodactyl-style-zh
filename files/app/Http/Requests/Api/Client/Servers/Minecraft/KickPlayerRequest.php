<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft;

use Pterodactyl\Contracts\Http\ClientPermissionsRequest;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ChecksThemePermissions;

/** Kicks an online player with a console command. */
class KickPlayerRequest extends ClientApiRequest implements ClientPermissionsRequest
{
    use ChecksThemePermissions;

    /** Kicking also needs minecraft.players (pterodactyl-style-zh). */
    public function authorize(): bool
    {
        return parent::authorize() && $this->holdsAny('minecraft.players');
    }

    public function permission(): string
    {
        return Permissions::ControlConsole->value;
    }

    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'regex:/^[.*]?[A-Za-z0-9_]{1,16}$/D'],
        ];
    }
}

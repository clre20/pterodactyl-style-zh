<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft;

/** Adds a player to, or removes one from, the whitelist, the operators or the banned players. */
class UpdatePlayerListRequest extends MinecraftModeRequest
{
    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'action' => ['required', 'string', 'in:add,remove'],
            // Java names, plus the "." or "*" prefix Floodgate gives Bedrock players.
            'name' => ['required', 'string', 'regex:/^[.*]?[A-Za-z0-9_]{1,16}$/D'],
        ];
    }
}

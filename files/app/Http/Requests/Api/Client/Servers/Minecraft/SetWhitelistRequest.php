<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Minecraft;

/** Turns the whitelist on or off. */
class SetWhitelistRequest extends MinecraftModeRequest
{
    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'enabled' => ['required', 'boolean'],
        ];
    }
}

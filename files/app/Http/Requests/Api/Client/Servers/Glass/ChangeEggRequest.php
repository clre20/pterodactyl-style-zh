<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Moves the server to another egg that shares one of its tags. */
class ChangeEggRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['settings.reinstall', 'tools.switch-core'];
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'egg_id' => ['required', 'integer'],
            'keep_variables' => ['sometimes', 'boolean'],
            'reinstall' => ['sometimes', 'boolean'],
        ];
    }
}

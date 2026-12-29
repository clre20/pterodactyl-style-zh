<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Replaces the server's quick commands. */
class UpdateQuickCommandsRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['control.console', 'tools.quick-commands'];
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'commands' => ['present', 'array', 'max:24'],
            'commands.*.label' => ['nullable', 'string', 'max:32'],
            'commands.*.command' => ['required', 'string', 'max:2000'],
            'commands.*.confirm' => ['sometimes', 'boolean'],
        ];
    }
}

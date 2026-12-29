<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Writes the server's own startup command, where an administrator allows it. */
class UpdateStartupCommandRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['startup.update', 'tools.startup-command'];
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            // Null puts the egg's default command back.
            'startup' => ['present', 'nullable', 'string', 'max:4096'],
        ];
    }
}

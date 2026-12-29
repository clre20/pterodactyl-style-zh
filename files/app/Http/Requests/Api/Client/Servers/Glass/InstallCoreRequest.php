<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Installs another server core and version into the server's files. */
class InstallCoreRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['minecraft.version', 'file.create', 'file.update', 'file.delete'];
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'type' => ['required', 'string', 'regex:/^[A-Z0-9_]{2,32}$/'],
            'version' => ['required', 'string', 'regex:/^[\w.+\-]{1,48}$/'],
            'build' => ['required', 'integer', 'min:1'],
            'wipe' => ['sometimes', 'boolean'],
        ];
    }
}

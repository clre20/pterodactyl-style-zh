<?php

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Files;

use Pterodactyl\Models\Permission;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;

class ResolveUnarchiveRequest extends ClientApiRequest
{
    /**
     * Same permission as unarchiving itself, which already replaced existing files.
     */
    public function permission(): string
    {
        return Permission::ACTION_FILE_CREATE;
    }

    public function rules(): array
    {
        return [
            'root' => 'sometimes|nullable|string',
            'file' => 'sometimes|nullable|string',
            // Only the hidden folder an unarchive created, never any other path.
            'token' => ['required', 'string', 'regex:/^\.unarchive-[a-f0-9]{16}$/'],
            // A list rather than a map: paths contain dots, which validation reads as nesting.
            'choices' => 'sometimes|array',
            'choices.*.path' => 'required|string',
            'choices.*.choice' => 'required|string|in:overwrite,keep,skip',
        ];
    }
}

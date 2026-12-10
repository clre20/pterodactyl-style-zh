<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Files;

/**
 * Finishes or cancels an unarchive that stopped to ask about existing files. Needs the
 * same permissions as starting it (file.create and file.update).
 */
class ResolveUnarchiveRequest extends DecompressFilesRequest
{
    /** The most per-file answers one request may carry. */
    public const int MAX_CHOICES = 1000;

    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'root' => ['sometimes', 'nullable', 'string', 'max:2048', 'not_regex:'.StartUnarchiveRequest::TRAVERSAL],
            'file' => ['sometimes', 'nullable', 'string', 'max:2048', 'not_regex:'.StartUnarchiveRequest::TRAVERSAL],
            // Only the hidden folder an unarchive created, never any other path.
            'token' => ['required', 'string', 'regex:/^\.unarchive-[a-f0-9]{16}$/D'],
            // A list rather than a map: paths contain dots, which validation reads as nesting.
            'choices' => ['sometimes', 'array', 'list', 'max:'.self::MAX_CHOICES],
            'choices.*.path' => ['required', 'string', 'max:4096'],
            'choices.*.choice' => ['required', 'string', 'in:overwrite,keep,skip'],
        ];
    }
}

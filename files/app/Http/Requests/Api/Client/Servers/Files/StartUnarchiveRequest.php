<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Files;

/**
 * Same permissions as unarchiving in place (file.create and file.update), which already
 * replaced existing files; the paths may not step out of the folder with "..".
 */
class StartUnarchiveRequest extends DecompressFilesRequest
{
    /** A ".." path segment, or a null byte. */
    public const string TRAVERSAL = '#(^|/)\.\.(/|$)|\x00#';

    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'root' => ['sometimes', 'nullable', 'string', 'max:2048', 'not_regex:'.self::TRAVERSAL],
            'file' => ['required', 'string', 'max:2048', 'not_regex:'.self::TRAVERSAL],
        ];
    }
}

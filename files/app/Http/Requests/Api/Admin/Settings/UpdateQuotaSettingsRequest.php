<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Settings;

use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;
use Pterodactyl\Services\Quotas\Quota;

/**
 * Turns self-service servers on or off and sets the default quota (pterodactyl-style-zh).
 */
class UpdateQuotaSettingsRequest extends AdminApiRequest
{
    public function permissions(): array
    {
        return [Permissions::AdminSettingsUpdate];
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        $rules = ['enabled' => ['required', 'boolean']];
        foreach (Quota::RESOURCES as $key) {
            $rules[$key] = ['required', 'integer', 'min:0', 'max:'.Quota::MAXIMUM];
        }

        return [
            ...$rules,
            'nodes' => ['present', 'array', 'list', 'max:'.Quota::LIST_LIMIT],
            'nodes.*' => ['integer', 'distinct', 'exists:nodes,id'],
            'eggs' => ['present', 'array', 'list', 'max:'.Quota::LIST_LIMIT],
            'eggs.*' => ['integer', 'distinct', 'exists:eggs,id'],
        ];
    }
}

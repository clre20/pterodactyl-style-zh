<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Users;

use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;
use Pterodactyl\Services\Quotas\Quota;

/**
 * Sets one user's own quota (pterodactyl-style-zh). A null resource, or null nodes or eggs,
 * follows the default quota.
 */
class UpdateUserQuotaRequest extends AdminApiRequest
{
    public function permissions(): array
    {
        return [Permissions::AdminUsersUpdate];
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        $rules = [];
        foreach (Quota::RESOURCES as $key) {
            $rules[$key] = ['present', 'nullable', 'integer', 'min:0', 'max:'.Quota::MAXIMUM];
        }

        return [
            ...$rules,
            'nodes' => ['present', 'nullable', 'array', 'list', 'max:'.Quota::LIST_LIMIT],
            'nodes.*' => ['integer', 'distinct', 'exists:nodes,id'],
            'eggs' => ['present', 'nullable', 'array', 'list', 'max:'.Quota::LIST_LIMIT],
            'eggs.*' => ['integer', 'distinct', 'exists:eggs,id'],
        ];
    }
}

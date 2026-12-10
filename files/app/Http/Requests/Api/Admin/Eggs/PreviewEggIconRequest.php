<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Eggs;

use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;

class PreviewEggIconRequest extends AdminApiRequest
{
    public function permissions(): array
    {
        return [Permissions::AdminEggsRead];
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'icon' => ['nullable', 'string', 'max:200'],
        ];
    }
}

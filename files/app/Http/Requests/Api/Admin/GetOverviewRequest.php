<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin;

class GetOverviewRequest extends AdminApiRequest
{
    /**
     * The overview spans every resource type, so it is limited to root administrators.
     */
    public function permissions(): array
    {
        return [];
    }
}

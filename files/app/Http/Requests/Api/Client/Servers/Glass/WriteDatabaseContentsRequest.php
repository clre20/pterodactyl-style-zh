<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Runs SQL against a database, or loads a dump into it. These read the data too. */
class WriteDatabaseContentsRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['database.update', 'database.view_password', 'tools.database-browse', 'tools.database-write'];
    }
}

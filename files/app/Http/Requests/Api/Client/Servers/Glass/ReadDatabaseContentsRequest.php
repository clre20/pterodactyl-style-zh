<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Servers\Glass;

/** Reads a database's tables and rows, or downloads it. */
class ReadDatabaseContentsRequest extends GlassRequest
{
    public function permissions(): array
    {
        return ['database.view_password', 'tools.database-browse'];
    }
}

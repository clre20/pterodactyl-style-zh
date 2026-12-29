<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\Response;
use Illuminate\Http\UploadedFile;
use PDOException;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\ReadDatabaseContentsRequest;
use Pterodactyl\Http\Requests\Api\Client\Servers\Glass\WriteDatabaseContentsRequest;
use Pterodactyl\Models\Database;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Databases\DatabaseExplorer;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * The contents of a server's database (pterodactyl-style-zh): browsing its tables, running SQL,
 * downloading it as a dump and replacing it with an uploaded one.
 */
class DatabaseExplorerController extends ClientApiController
{
    private const int MAX_PER_PAGE = 200;

    private const int MAX_SQL = 102_400;

    /** Largest dump accepted, in KiB. PHP's own upload limit may be lower. */
    private const int MAX_IMPORT_KB = 512_000;

    /**
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function tables(ReadDatabaseContentsRequest $request, Server $server, Database $database): array
    {
        $explorer = $this->open($database);

        return ['object' => 'database_tables', 'attributes' => ['tables' => $explorer->tables()]];
    }

    /**
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function table(ReadDatabaseContentsRequest $request, Server $server, Database $database, string $table): array
    {
        $explorer = $this->open($database);
        throw_unless($explorer->hasTable($table), NotFoundHttpException::class, __('The table :table does not exist.', ['table' => $table]));

        $columns = $explorer->columns($table);
        $sort = $request->string('sort')->toString();
        $sort = in_array($sort, array_column($columns, 'name'), true) ? $sort : null;
        $perPage = max(1, min(self::MAX_PER_PAGE, $request->integer('per_page', 50)));
        $page = max(1, $request->integer('page', 1));
        $type = collect($explorer->tables())->firstWhere('name', $table)['type'] ?? 'table';

        try {
            $rows = $explorer->rows($table, $page, $perPage, $sort, $request->string('direction')->toString() === 'desc');
        } catch (PDOException $exception) {
            throw new DisplayException(DatabaseExplorer::errorMessage($exception), $exception);
        }

        return [
            'object' => 'database_table',
            'attributes' => [
                'name' => $table,
                'type' => $type,
                'columns' => $columns,
                'page' => $page,
                'per_page' => $perPage,
                ...$rows,
                'create' => $explorer->createStatement($table, $type),
            ],
        ];
    }

    /**
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function query(WriteDatabaseContentsRequest $request, Server $server, Database $database): array
    {
        $request->validate(['sql' => ['required', 'string', 'max:'.self::MAX_SQL]]);
        $sql = mb_trim($request->string('sql')->toString());
        $explorer = $this->open($database);

        try {
            $result = $explorer->run(mb_rtrim($sql, "; \n\r\t"));
        } catch (PDOException $exception) {
            return ['object' => 'database_query', 'attributes' => ['error' => DatabaseExplorer::errorMessage($exception)]];
        }

        // Reading leaves no trace in the log; changes do.
        if ($result['columns'] === []) {
            Activity::event('server:database.query')
                ->subject($database)
                ->property(['name' => $database->database, 'sql' => mb_strimwidth($sql, 0, 500, '…')])
                ->log();
        }

        return ['object' => 'database_query', 'attributes' => $result];
    }

    public function export(ReadDatabaseContentsRequest $request, Server $server, Database $database): StreamedResponse
    {
        $explorer = $this->open($database);
        $name = sprintf('%s-%s.sql', $database->database, now()->format('Ymd-His'));

        Activity::event('server:database.export')->subject($database)->property('name', $database->database)->log();

        return new StreamedResponse(function () use ($explorer): void {
            set_time_limit(0);
            $explorer->dump(function (string $chunk): void {
                echo $chunk;
                flush();
            }, (string) config('app.name', 'Pterodactyl'));
        }, Response::HTTP_OK, [
            'Content-Type' => 'application/sql; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="'.$name.'"',
            'Cache-Control' => 'no-store',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    /**
     * @return array{object: string, attributes: array<string, mixed>}
     */
    public function import(WriteDatabaseContentsRequest $request, Server $server, Database $database): array
    {
        $request->validate([
            'file' => ['required', 'file', 'max:'.self::MAX_IMPORT_KB],
            'wipe' => ['sometimes', 'boolean'],
        ]);

        $file = $request->file('file');
        throw_unless($file instanceof UploadedFile && $file->isValid(), HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('The file could not be uploaded.'));

        $extension = mb_strtolower($file->getClientOriginalExtension());
        throw_unless(in_array($extension, ['sql', 'gz'], true), HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('Upload a .sql or .sql.gz file.'));

        // gzopen reads a plain file as is, so one path covers both.
        $stream = gzopen($file->getRealPath(), 'rb');
        throw_if($stream === false, HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('The file could not be read.'));

        set_time_limit(0);
        $explorer = $this->open($database);
        $wipe = $request->boolean('wipe');

        try {
            $result = $explorer->import($stream, $wipe);
        } finally {
            gzclose($stream);
        }

        Activity::event('server:database.import')
            ->subject($database)
            ->property([
                'name' => $database->database,
                'file' => $file->getClientOriginalName(),
                'wipe' => $wipe,
                'statements' => $result['executed'],
                'failed' => $result['error'] !== null,
            ])
            ->log();

        return ['object' => 'database_import', 'attributes' => $result];
    }

    private function open(Database $database): DatabaseExplorer
    {
        $database->loadMissing('host');

        return DatabaseExplorer::connect($database);
    }
}

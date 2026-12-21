<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Usage;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\QueryParam;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Usage\GetUsageRequest;
use Pterodactyl\Services\Usage\UsageReport;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

#[Group('Admin API', 'Root administrator endpoints for managing panel configuration and resources.')]
#[Subgroup('Usage', 'Resource usage statistics collected from Wings every minute.')]
#[QueryParam('range', 'string', 'The period to report.', required: false, example: 'today', enum: ['today', 'month', 'year', 'custom'])]
#[QueryParam('from', 'string', 'The first day of a custom range (Y-m-d, panel timezone).', required: false, example: '2026-12-01')]
#[QueryParam('to', 'string', 'The last day of a custom range (Y-m-d, inclusive).', required: false, example: '2026-12-10')]
class UsageController extends AdminApiController
{
    public function __construct(private readonly UsageReport $report) {}

    /**
     * Panel-wide usage: totals and a time series (sums over every node).
     */
    #[Endpoint('Get usage overview', 'Returns panel-wide usage totals and a time series, hourly for ranges up to two days and daily otherwise. With `node` or `server`, the totals, series and counts are of that node or server, which is returned as well.')]
    #[QueryParam('node', 'integer', 'Report one node, including a deleted one. Not with `server`.', required: false, example: 3)]
    #[QueryParam('server', 'integer', 'Report one server, including a deleted one. Not with `node`.', required: false, example: 12)]
    public function overview(GetUsageRequest $request): JsonResponse
    {
        $range = $request->usageRange();
        $filter = $request->filter();
        $response = ['range' => $range->toArray()];

        if ($filter !== null) {
            $response[$filter[0]] = $this->details($filter[0], $filter[1]);
        }

        $series = $filter === null ? $this->report->series($range) : $this->report->series($range, $filter[0], $filter[1]);

        return new JsonResponse([
            ...$response,
            'counts' => $this->report->counts($range, $filter),
            'totals' => $this->report->totals($series),
            'series' => $series,
        ]);
    }

    /**
     * Live and deleted servers or nodes matching a search, for the usage page's pickers.
     */
    #[Endpoint('Search usage subjects', 'Returns up to 20 live or deleted servers (or nodes) whose name, UUID or id matches the search. Deleted ones are found in the recorded usage.')]
    #[QueryParam('type', 'string', 'What to search.', required: false, example: 'servers', enum: ['servers', 'nodes'])]
    #[QueryParam('search', 'string', 'Part of a name, the start of a UUID, or an id. Empty lists the first results.', required: false, example: 'lobby')]
    public function subjects(GetUsageRequest $request): JsonResponse
    {
        return new JsonResponse([
            'type' => $request->rankingType(),
            'data' => $this->report->search($request->rankingType(), $request->string('search')->toString()),
        ]);
    }

    /**
     * Servers or nodes ranked by a measure.
     */
    #[Endpoint('Get usage ranking', 'Returns servers or nodes ranked by a usage measure. Deleted servers and nodes are included.')]
    #[QueryParam('type', 'string', 'What to rank.', required: false, example: 'servers', enum: ['servers', 'nodes'])]
    #[QueryParam('sort', 'string', 'The measure to sort by. Prefix with "-" for descending order. `temperature_avg` and `temperature_max` sort nodes only.', required: false, example: '-cpu_avg')]
    #[QueryParam('limit', 'integer', 'Rows to return. The maximum is 500.', required: false, example: 50)]
    #[QueryParam('node', 'integer', 'Only the servers that ran on this node (or, ranking nodes, this node). Not with `server`.', required: false, example: 3)]
    #[QueryParam('server', 'integer', 'Only this server (or, ranking nodes, the nodes it ran on). Not with `node`.', required: false, example: 12)]
    public function ranking(GetUsageRequest $request): JsonResponse
    {
        $range = $request->usageRange();
        [$sort, $direction] = $request->sorting();

        return new JsonResponse([
            'range' => $range->toArray(),
            'type' => $request->rankingType(),
            'data' => $this->report->ranking($range, $request->rankingType(), $sort, $direction, $request->integer('limit', 50), $request->filter()),
        ]);
    }

    /**
     * One node's usage, including a deleted node's recorded history.
     */
    #[Endpoint('Get node usage', 'Returns the usage totals and time series of one node.')]
    public function node(GetUsageRequest $request, int $id): JsonResponse
    {
        return $this->subject($request, 'node', $id);
    }

    /**
     * One server's usage, including a deleted server's recorded history.
     */
    #[Endpoint('Get server usage', 'Returns the usage totals and time series of one server.')]
    public function server(GetUsageRequest $request, int $id): JsonResponse
    {
        return $this->subject($request, 'server', $id);
    }

    /**
     * The ranking as a CSV file, streamed.
     */
    #[Endpoint('Export usage', 'Streams the server or node ranking for the range as a CSV file; with `server`, that server\'s usage per hour or day instead.')]
    #[QueryParam('type', 'string', 'What to export.', required: false, example: 'servers', enum: ['servers', 'nodes'])]
    #[QueryParam('node', 'integer', 'Only the servers that ran on this node (or, exporting nodes, this node). Not with `server`.', required: false, example: 3)]
    #[QueryParam('server', 'integer', 'Export this server\'s usage per hour or day. Not with `node`.', required: false, example: 12)]
    public function export(GetUsageRequest $request): StreamedResponse
    {
        $range = $request->usageRange();
        $filter = $request->filter();
        ['from' => $from, 'to' => $to] = $range->toArray();

        if ($filter !== null && $filter[0] === 'server') {
            $this->details('server', $filter[1]);
            $header = [__('Period'), __('Online hours'), __('CPU average (%)'), __('CPU peak (%)'), __('Memory average (bytes)'), __('Memory peak (bytes)'), __('Disk latest (bytes)'), __('Disk peak (bytes)'), __('Inbound (bytes)'), __('Outbound (bytes)')];

            return $this->csv(sprintf('usage-server-%d-%s-%s.csv', $filter[1], $from, $to), $header, function () use ($range, $filter): iterable {
                foreach ($this->report->series($range, 'server', $filter[1]) as $point) {
                    if ($point['samples'] === null) {
                        continue;
                    }

                    yield [$point['period'], round($point['samples'] / 60, 2), $point['cpu_avg'], $point['cpu_max'], $point['memory_avg'], $point['memory_max'], $point['disk'], $point['disk_max'], $point['network_rx'], $point['network_tx']];
                }
            });
        }

        $type = $request->rankingType();
        [$sort, $direction] = $request->sorting();
        $servers = $type === 'servers';
        $filename = $filter === null
            ? sprintf('usage-%s-%s-%s.csv', $type, $from, $to)
            : sprintf('usage-node-%d-%s-%s-%s.csv', $filter[1], $type, $from, $to);

        $header = $servers
            ? [__('ID'), 'UUID', __('Server'), __('Node'), __('Owner'), __('Deleted')]
            : [__('ID'), __('Node'), __('Deleted')];
        $header = [...$header, __('Online hours'), __('CPU average (%)'), __('CPU peak (%)'), __('Memory average (bytes)'), __('Memory peak (bytes)'), __('Disk peak (bytes)'), __('Inbound (bytes)'), __('Outbound (bytes)')];
        if (! $servers) {
            // The host CPU temperature, read by the host stats agent beside Wings.
            $header = [...$header, __('Temperature average (°C)'), __('Temperature peak (°C)')];
        }

        return $this->csv($filename, $header, function () use ($range, $type, $sort, $direction, $servers, $filter): iterable {
            foreach ($this->report->ranking($range, $type, $sort, $direction, UsageReport::MAX_EXPORT_ROWS, $filter) as $row) {
                $identity = $servers
                    ? [$row['id'], $row['uuid'], $row['name'], $row['node_name'] ?? $row['node_id'], $row['owner'] ?? $row['owner_id'], $row['deleted'] ? __('Yes') : __('No')]
                    : [$row['id'], $row['name'], $row['deleted'] ? __('Yes') : __('No')];

                yield [
                    ...$identity,
                    $row['online_hours'],
                    $row['cpu_avg'],
                    $row['cpu_max'],
                    $row['memory_avg'],
                    $row['memory_max'],
                    $row['disk_max'],
                    $row['network_rx'],
                    $row['network_tx'],
                    ...($servers ? [] : [$row['temperature_avg'] ?? null, $row['temperature_max'] ?? null]),
                ];
            }
        });
    }

    /**
     * Streams rows as a CSV download.
     *
     * @param  list<string>  $header
     * @param  callable(): iterable<array<mixed>>  $rows
     */
    private function csv(string $filename, array $header, callable $rows): StreamedResponse
    {
        return response()->streamDownload(function () use ($header, $rows): void {
            $out = fopen('php://output', 'wb');
            if ($out === false) {
                return;
            }

            // A byte order mark, so spreadsheet software reads the names as UTF-8.
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $header, escape: '');

            foreach ($rows() as $row) {
                fputcsv($out, array_map(
                    fn (mixed $value): bool|float|int|string|null => match (true) {
                        // Server names are chosen by users; keep spreadsheets from reading them as formulas.
                        is_string($value) && preg_match('/\A[=+\-@\t\r]/', $value) === 1 => "'".$value,
                        is_scalar($value) => $value,
                        default => null,
                    },
                    array_values($row),
                ), escape: '');
            }

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'no-store']);
    }

    /**
     * @param  'node'|'server'  $subject
     */
    private function subject(GetUsageRequest $request, string $subject, int $id): JsonResponse
    {
        $details = $this->details($subject, $id);
        $range = $request->usageRange();
        $series = $this->report->series($range, $subject, $id);

        return new JsonResponse([
            'range' => $range->toArray(),
            $subject => $details,
            'totals' => $this->report->totals($series),
            'series' => $series,
        ]);
    }

    /**
     * A live node or server, or one with recorded usage; a 404 otherwise.
     *
     * @param  'node'|'server'  $subject
     * @return array<string, mixed>
     */
    private function details(string $subject, int $id): array
    {
        return $this->report->subject($subject, $id) ?? throw new NotFoundHttpException($subject === 'node'
            ? __('No usage has been recorded for this node.')
            : __('No usage has been recorded for this server.'));
    }
}

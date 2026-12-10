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
    #[Endpoint('Get usage overview', 'Returns panel-wide usage totals and a time series, hourly for ranges up to two days and daily otherwise.')]
    public function overview(GetUsageRequest $request): JsonResponse
    {
        $range = $request->usageRange();
        $series = $this->report->series($range);

        return new JsonResponse([
            'range' => $range->toArray(),
            'counts' => $this->report->counts($range),
            'totals' => $this->report->totals($series),
            'series' => $series,
        ]);
    }

    /**
     * Servers or nodes ranked by a measure.
     */
    #[Endpoint('Get usage ranking', 'Returns servers or nodes ranked by a usage measure. Deleted servers and nodes are included.')]
    #[QueryParam('type', 'string', 'What to rank.', required: false, example: 'servers', enum: ['servers', 'nodes'])]
    #[QueryParam('sort', 'string', 'The measure to sort by. Prefix with "-" for descending order.', required: false, example: '-cpu_avg')]
    #[QueryParam('limit', 'integer', 'Rows to return. The maximum is 500.', required: false, example: 50)]
    public function ranking(GetUsageRequest $request): JsonResponse
    {
        $range = $request->usageRange();
        [$sort, $direction] = $request->sorting();

        return new JsonResponse([
            'range' => $range->toArray(),
            'type' => $request->rankingType(),
            'data' => $this->report->ranking($range, $request->rankingType(), $sort, $direction, $request->integer('limit', 50)),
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
    #[Endpoint('Export usage', 'Streams the server or node ranking for the range as a CSV file.')]
    #[QueryParam('type', 'string', 'What to export.', required: false, example: 'servers', enum: ['servers', 'nodes'])]
    public function export(GetUsageRequest $request): StreamedResponse
    {
        $range = $request->usageRange();
        $type = $request->rankingType();
        [$sort, $direction] = $request->sorting();
        $servers = $type === 'servers';
        $filename = sprintf('usage-%s-%s-%s.csv', $type, $range->toArray()['from'], $range->toArray()['to']);

        $header = $servers
            ? [__('ID'), 'UUID', __('Server'), __('Node'), __('Owner'), __('Deleted')]
            : [__('ID'), __('Node'), __('Deleted')];
        $header = [...$header, __('Online hours'), __('CPU average (%)'), __('CPU peak (%)'), __('Memory average (bytes)'), __('Memory peak (bytes)'), __('Disk peak (bytes)'), __('Inbound (bytes)'), __('Outbound (bytes)')];

        return response()->streamDownload(function () use ($range, $type, $sort, $direction, $servers, $header): void {
            $out = fopen('php://output', 'wb');
            if ($out === false) {
                return;
            }

            // A byte order mark, so spreadsheet software reads the names as UTF-8.
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $header, escape: '');

            foreach ($this->report->ranking($range, $type, $sort, $direction, UsageReport::MAX_EXPORT_ROWS) as $row) {
                $identity = $servers
                    ? [$row['id'], $row['uuid'], $row['name'], $row['node_name'] ?? $row['node_id'], $row['owner'] ?? $row['owner_id'], $row['deleted'] ? __('Yes') : __('No')]
                    : [$row['id'], $row['name'], $row['deleted'] ? __('Yes') : __('No')];

                fputcsv($out, array_map(
                    fn (mixed $value): bool|float|int|string|null => match (true) {
                        // Server names are chosen by users; keep spreadsheets from reading them as formulas.
                        is_string($value) && preg_match('/\A[=+\-@\t\r]/', $value) === 1 => "'".$value,
                        is_scalar($value) => $value,
                        default => null,
                    },
                    [
                        ...$identity,
                        $row['online_hours'],
                        $row['cpu_avg'],
                        $row['cpu_max'],
                        $row['memory_avg'],
                        $row['memory_max'],
                        $row['disk_max'],
                        $row['network_rx'],
                        $row['network_tx'],
                    ],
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
        $details = $this->report->subject($subject, $id);
        if ($details === null) {
            throw new NotFoundHttpException($subject === 'node'
                ? __('No usage has been recorded for this node.')
                : __('No usage has been recorded for this server.'));
        }

        $range = $request->usageRange();
        $series = $this->report->series($range, $subject, $id);

        return new JsonResponse([
            'range' => $range->toArray(),
            $subject => $details,
            'totals' => $this->report->totals($series),
            'series' => $series,
        ]);
    }
}

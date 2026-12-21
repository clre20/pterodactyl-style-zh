<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Usage;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Usage\GetUsageRequest;
use Pterodactyl\Http\Requests\Api\Admin\Usage\PurgeUsageRequest;
use Pterodactyl\Http\Requests\Api\Admin\Usage\UpdateUsageRetentionRequest;
use Pterodactyl\Services\Usage\UsageCollector;
use Pterodactyl\Services\Usage\UsageRetention;
use Pterodactyl\Services\Usage\UsageStore;

/**
 * Managing the recorded usage (pterodactyl-style-zh): how long it is kept, and deleting it.
 */
#[Group('Admin API', 'Root administrator endpoints for managing panel configuration and resources.')]
#[Subgroup('Usage', 'Resource usage statistics collected from Wings every minute.')]
class UsageDataController extends AdminApiController
{
    public function __construct(
        private readonly UsageRetention $retention,
        private readonly UsageStore $store,
        private readonly UsageCollector $collector,
    ) {}

    #[Endpoint('Get usage retention', 'Returns how long hourly detail and daily summaries are kept, the limits, and the last scheduled prune.')]
    public function retention(GetUsageRequest $request): JsonResponse
    {
        return $this->respondRetention();
    }

    #[Endpoint('Update usage retention', 'Sets how long hourly detail and daily summaries are kept. The daily prune (00:37, panel timezone) applies it.')]
    #[BodyParam('hourly_days', 'integer', 'Days of hourly detail to keep, 1–365.', required: true, example: 90)]
    #[BodyParam('daily_auto_delete', 'boolean', 'Delete daily summaries older than `daily_days`; false keeps them forever.', required: true, example: true)]
    #[BodyParam('daily_days', 'integer', 'Days of daily summaries to keep, 1–3650.', required: true, example: 730)]
    public function updateRetention(UpdateUsageRetentionRequest $request): JsonResponse
    {
        $before = $this->retention->get();
        $after = $this->retention->update($request->normalize());

        if ($before !== $after) {
            Activity::event('admin:usage.retention')
                ->property(['old' => $before, 'new' => $after])
                ->log();
        }

        return $this->respondRetention();
    }

    #[Endpoint('Delete usage', 'Deletes recorded usage of everything, one node or one server (deleted ones included), over all time, before a day or a span of days (panel timezone, inclusive), hourly, daily or both. With `dry_run` nothing is deleted and the counts are what would be.')]
    #[BodyParam('scope', 'string', 'What to delete.', required: true, example: 'server', enum: ['all', 'node', 'server'])]
    #[BodyParam('id', 'integer', 'The node or server id; not with scope `all`.', required: false, example: 12)]
    #[BodyParam('include_servers', 'boolean', 'With scope `node`: also delete the usage of the servers recorded on that node.', required: false, example: false)]
    #[BodyParam('period', 'string', 'Which days.', required: true, example: 'range', enum: ['all', 'before', 'range'])]
    #[BodyParam('before', 'string', 'With period `before`: delete everything before this day (Y-m-d).', required: false, example: '2026-01-01')]
    #[BodyParam('from', 'string', 'With period `range`: the first day (Y-m-d).', required: false, example: '2026-11-01')]
    #[BodyParam('to', 'string', 'With period `range`: the last day (Y-m-d, inclusive).', required: false, example: '2026-11-30')]
    #[BodyParam('granularity', 'string', 'Which rows.', required: true, example: 'both', enum: ['hourly', 'daily', 'both'])]
    #[BodyParam('dry_run', 'boolean', 'Only count the rows.', required: false, example: true)]
    #[BodyParam('confirm', 'boolean', 'Must be true unless `dry_run` is.', required: false, example: true)]
    public function purge(PurgeUsageRequest $request): JsonResponse
    {
        $purge = $request->purge();

        if ($request->dryRun()) {
            return $this->respondCounts(true, $this->store->countPurge($purge));
        }

        $deleted = $this->store->purge($purge);
        // After the rows: a collection that reloads a missing hour then finds them gone as well.
        $this->collector->forget($purge);

        Activity::event('admin:usage.delete')
            ->property([...$purge->describe(), 'deleted' => array_sum($deleted)])
            ->log();

        return $this->respondCounts(false, $deleted);
    }

    /**
     * @param  array<string, int>  $counts
     */
    private function respondCounts(bool $dryRun, array $counts): JsonResponse
    {
        $rows = [
            'server_hourly' => $counts[UsageStore::SERVER_HOURLY] ?? 0,
            'server_daily' => $counts[UsageStore::SERVER_DAILY] ?? 0,
            'node_hourly' => $counts[UsageStore::NODE_HOURLY] ?? 0,
            'node_daily' => $counts[UsageStore::NODE_DAILY] ?? 0,
        ];

        return new JsonResponse(['dry_run' => $dryRun, 'rows' => $rows, 'total' => array_sum($rows)]);
    }

    private function respondRetention(): JsonResponse
    {
        return new JsonResponse([
            'settings' => $this->retention->get(),
            'defaults' => UsageRetention::defaults(),
            'limits' => [
                'hourly_days' => ['min' => UsageRetention::MIN_HOURLY_DAYS, 'max' => UsageRetention::MAX_HOURLY_DAYS],
                'daily_days' => ['min' => UsageRetention::MIN_DAILY_DAYS, 'max' => UsageRetention::MAX_DAILY_DAYS],
                'daily_presets' => UsageRetention::DAILY_PRESETS,
            ],
            'last_prune' => $this->retention->lastPrune(),
            'timezone' => config()->string('app.timezone'),
        ]);
    }
}

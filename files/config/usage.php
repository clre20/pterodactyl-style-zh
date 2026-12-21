<?php

declare(strict_types=1);

return [
    /*
    |--------------------------------------------------------------------------
    | Usage Statistics
    |--------------------------------------------------------------------------
    |
    | The scheduler asks every node for its servers' resource usage once a
    | minute (one request per node), buffers the samples in the cache and
    | writes them as hourly rows every five minutes. Daily rows are rolled up
    | from the hourly rows; old rows are pruned once a day.
    |
    */

    'enabled' => (bool) env('USAGE_STATS_ENABLED', true),

    // Seconds to wait for a node before skipping it for this minute.
    'timeout' => (int) env('USAGE_STATS_TIMEOUT', 5),

    // Minutes a node that did not answer is skipped before it is asked again.
    'backoff' => (int) env('USAGE_STATS_BACKOFF', 3),

    // Defaults only: once an administrator saves the retention on the usage page
    // (資料管理), the stored values apply (Pterodactyl\Services\Usage\UsageRetention).
    'retention' => [
        'hourly_days' => (int) env('USAGE_STATS_HOURLY_DAYS', 90),
        'daily_days' => (int) env('USAGE_STATS_DAILY_DAYS', 730),
    ],

    // The longest custom range the admin API accepts.
    'max_range_days' => (int) env('USAGE_STATS_MAX_RANGE_DAYS', 731),
];

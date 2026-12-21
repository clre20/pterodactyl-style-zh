<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands\Usage;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Services\Usage\UsageRetention;
use Pterodactyl\Services\Usage\UsageStore;
use Throwable;

#[Description('Deletes usage statistics older than the retention set on the usage page (default: usage.retention).')]
#[Signature('p:usage:prune')]
class PruneUsageCommand extends Command
{
    public function handle(UsageStore $store, UsageRetention $retention): int
    {
        try {
            $hourlyDays = $retention->hourlyDays();
            $dailyDays = $retention->dailyDays();
            $deleted = $store->prune($hourlyDays, $dailyDays);
            $total = array_sum($deleted);

            $retention->recordPrune($total);
            Log::info('[usage] Pruned expired usage rows.', [
                'hourly_days' => $hourlyDays,
                'daily_days' => $dailyDays ?? 'forever',
                'deleted' => $deleted,
            ]);

            $this->info(sprintf(
                'Deleted %d expired usage rows (hourly detail older than %d days; daily summaries %s).',
                $total,
                $hourlyDays,
                $dailyDays === null ? 'kept forever' : sprintf('older than %d days', $dailyDays),
            ));
        } catch (Throwable $exception) {
            report($exception);
            $this->error('Usage pruning failed: '.$exception->getMessage());
        }

        return self::SUCCESS;
    }
}

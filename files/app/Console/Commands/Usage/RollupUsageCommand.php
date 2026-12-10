<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands\Usage;

use Carbon\CarbonImmutable;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Pterodactyl\Services\Usage\UsageStore;
use Throwable;

#[Description('Builds the daily usage statistics from the hourly ones (yesterday and today by default).')]
#[Signature('p:usage:rollup {--day= : Only roll up this day (Y-m-d, panel timezone).}')]
class RollupUsageCommand extends Command
{
    public function handle(UsageStore $store): int
    {
        $day = $this->option('day');
        if (is_string($day) && $day !== '') {
            $date = CarbonImmutable::createFromFormat('!Y-m-d', $day);
            if (! $date) {
                $this->error('The "--day" option must be a date formatted as Y-m-d.');

                return self::INVALID;
            }

            $days = [$date];
        } else {
            // Yesterday is final once the first run after midnight has seen its last hour;
            // today is rebuilt every hour so month and year views stay current.
            $days = [CarbonImmutable::yesterday(), CarbonImmutable::today()];
        }

        try {
            foreach ($days as $date) {
                $rows = $store->rollup($date);
                $this->info(sprintf('Rolled up %d rows for %s.', $rows, $date->toDateString()));
            }
        } catch (Throwable $exception) {
            report($exception);
            $this->error('Usage rollup failed: '.$exception->getMessage());
        }

        return self::SUCCESS;
    }
}

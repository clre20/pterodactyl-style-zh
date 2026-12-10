<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands\Usage;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Pterodactyl\Services\Usage\UsageCollector;
use Throwable;

#[Description('Samples the resource usage of every server from its node and buffers it for the usage statistics.')]
#[Signature('p:usage:collect {--flush : Only write the buffered samples to the database.}')]
class CollectUsageCommand extends Command
{
    public function handle(UsageCollector $collector): int
    {
        // A failed sample is skipped, never retried: it must not hold up the scheduler.
        try {
            if ($this->option('flush')) {
                $collector->flush();
                $this->info('Buffered usage written.');

                return self::SUCCESS;
            }

            $result = $collector->collect();
            $this->info(sprintf(
                'Sampled %d servers on %d nodes (%d unreachable)%s.',
                $result['servers'],
                $result['nodes'],
                $result['failed'],
                $result['flushed'] ? ', buffer written' : ''
            ));
        } catch (Throwable $exception) {
            report($exception);
            $this->error('Usage collection failed: '.$exception->getMessage());
        }

        return self::SUCCESS;
    }
}

<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands\Usage;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Pterodactyl\Services\Usage\UsageStore;
use Throwable;

#[Description('Deletes usage statistics older than the configured retention (usage.retention).')]
#[Signature('p:usage:prune')]
class PruneUsageCommand extends Command
{
    public function handle(UsageStore $store): int
    {
        try {
            $this->info(sprintf('Deleted %d expired usage rows.', $store->prune()));
        } catch (Throwable $exception) {
            report($exception);
            $this->error('Usage pruning failed: '.$exception->getMessage());
        }

        return self::SUCCESS;
    }
}

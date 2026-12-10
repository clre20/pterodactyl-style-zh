<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Usage statistics, collected from Wings every minute and kept as hourly and daily rows.
 *
 * The rows deliberately carry no foreign keys: a deleted server or node keeps its history,
 * and each row stores a snapshot of the name (and owner) it had while it was measured.
 * Periods are in the panel timezone (config app.timezone), like every other panel timestamp.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['usage_server_hourly' => 'dateTime', 'usage_server_daily' => 'date'] as $name => $period) {
            Schema::create($name, function (Blueprint $table) use ($period): void {
                $table->id();
                $table->unsignedInteger('server_id');
                $table->char('server_uuid', 36);
                $table->string('server_name');
                $table->unsignedInteger('node_id');
                $table->unsignedInteger('owner_id')->nullable();
                $table->{$period}('period');
                $this->metrics($table);

                $table->unique(['server_id', 'period']);
                $table->index(['period', 'server_id']);
                $table->index(['node_id', 'period']);
            });
        }

        foreach (['usage_node_hourly' => 'dateTime', 'usage_node_daily' => 'date'] as $name => $period) {
            Schema::create($name, function (Blueprint $table) use ($period): void {
                $table->id();
                $table->unsignedInteger('node_id');
                $table->string('node_name');
                $table->{$period}('period');
                $this->metrics($table);

                $table->unique(['node_id', 'period']);
                $table->index(['period', 'node_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('usage_server_hourly');
        Schema::dropIfExists('usage_server_daily');
        Schema::dropIfExists('usage_node_hourly');
        Schema::dropIfExists('usage_node_daily');
    }

    /**
     * Averages are over the minutes sampled; `samples` is that number of minutes
     * (for a server, the minutes it was running; for a node, the minutes it answered).
     */
    private function metrics(Blueprint $table): void
    {
        $table->unsignedInteger('samples')->default(0);
        $table->double('cpu_avg')->default(0);
        $table->double('cpu_max')->default(0);
        $table->unsignedBigInteger('memory_avg')->default(0);
        $table->unsignedBigInteger('memory_max')->default(0);
        $table->unsignedBigInteger('disk_last')->default(0);
        $table->unsignedBigInteger('disk_max')->default(0);
        $table->unsignedBigInteger('network_rx')->default(0);
        $table->unsignedBigInteger('network_tx')->default(0);
        $table->timestamp('updated_at')->nullable();
    }
};

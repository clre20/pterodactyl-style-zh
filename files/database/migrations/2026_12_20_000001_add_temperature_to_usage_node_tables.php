<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Host CPU temperature of a node, from the host stats agent that runs beside Wings.
 * `temperature_samples` is the number of minutes a temperature was read; the average
 * is over those minutes only. Server tables get nothing: containers have no temperature.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['usage_node_hourly', 'usage_node_daily'] as $name) {
            Schema::table($name, function (Blueprint $table): void {
                $table->unsignedInteger('temperature_samples')->default(0)->after('network_tx');
                $table->double('temperature_avg')->nullable()->after('temperature_samples');
                $table->double('temperature_max')->nullable()->after('temperature_avg');
            });
        }
    }

    public function down(): void
    {
        foreach (['usage_node_hourly', 'usage_node_daily'] as $name) {
            Schema::table($name, function (Blueprint $table): void {
                $table->dropColumn(['temperature_samples', 'temperature_avg', 'temperature_max']);
            });
        }
    }
};

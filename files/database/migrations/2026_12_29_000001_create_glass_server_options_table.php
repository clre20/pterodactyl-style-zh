<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Per-server options of pterodactyl-style-zh: whether an administrator lets the server's users
 * write their own startup command, and the server's quick console commands, shared by everyone
 * who can use its console.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('glass_server_options')) {
            return;
        }

        Schema::create('glass_server_options', function (Blueprint $table): void {
            $table->unsignedInteger('server_id')->primary();
            $table->boolean('custom_startup')->default(false);
            $table->json('quick_commands')->nullable();
            $table->timestamps();

            $table->foreign('server_id')->references('id')->on('servers')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('glass_server_options');
    }
};

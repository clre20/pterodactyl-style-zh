<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What an API key may do beyond the stock panel (pterodactyl-style-zh). For an account key: the
 * servers and the server permissions it is limited to (null is no limit). For an application
 * key: its read and write access to the theme's own admin resources, which the core r_* columns
 * of api_keys do not cover.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('glass_api_key_scopes')) {
            return;
        }

        Schema::create('glass_api_key_scopes', function (Blueprint $table): void {
            $table->unsignedInteger('api_key_id')->primary();
            $table->json('servers')->nullable();
            $table->json('permissions')->nullable();
            $table->json('admin')->nullable();
            $table->timestamps();

            $table->foreign('api_key_id')->references('id')->on('api_keys')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('glass_api_key_scopes');
    }
};

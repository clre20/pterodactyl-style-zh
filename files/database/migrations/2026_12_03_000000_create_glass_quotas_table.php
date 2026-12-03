<?php

use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Database\Migrations\Migration;

/**
 * Per-user resource quotas for self-service servers (pterodactyl-style-zh).
 * A null column means "use the default quota" from Admin → Settings → Quotas.
 * restore.sh drops this table and its migration record.
 */
return new class () extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('glass_quotas')) {
            return;
        }

        Schema::create('glass_quotas', function (Blueprint $table) {
            $table->unsignedInteger('user_id')->primary();
            $table->unsignedInteger('servers')->nullable();
            $table->unsignedInteger('cpu')->nullable();
            $table->unsignedInteger('memory')->nullable();
            $table->unsignedInteger('disk')->nullable();
            $table->unsignedInteger('databases')->nullable();
            $table->unsignedInteger('backups')->nullable();
            $table->unsignedInteger('allocations')->nullable();
            $table->json('nodes')->nullable();
            $table->json('eggs')->nullable();
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('glass_quotas');
    }
};

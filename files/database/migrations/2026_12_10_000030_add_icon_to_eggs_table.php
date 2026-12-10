<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The Font Awesome Free icon (and optional colour) shown for every server that uses an egg.
 * The icon is stored normalised as "<style>:<name>", for example "s:cube" or "b:discord".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('eggs', function (Blueprint $table): void {
            $table->string('icon', 80)->nullable()->after('description');
            $table->char('icon_color', 7)->nullable()->after('icon');
        });
    }

    public function down(): void
    {
        Schema::table('eggs', function (Blueprint $table): void {
            $table->dropColumn(['icon', 'icon_color']);
        });
    }
};

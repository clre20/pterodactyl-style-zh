<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Servers;

use Illuminate\Support\Facades\DB;
use Pterodactyl\Models\Server;
use stdClass;

/**
 * Per-server options of pterodactyl-style-zh, kept in glass_server_options. A server without a
 * row has the defaults: its startup command is the administrator's, and it has no quick commands.
 *
 * @phpstan-type QuickCommand array{label: string, command: string, confirm: bool}
 */
final class ServerOptions
{
    public const int MAX_QUICK_COMMANDS = 24;

    public const int MAX_LABEL = 32;

    /** A quick command may hold several console commands, one per line. */
    public const int MAX_COMMAND = 2000;

    private const string TABLE = 'glass_server_options';

    public static function customStartupAllowed(Server $server): bool
    {
        return (bool) (self::row($server)?->custom_startup ?? false);
    }

    public static function setCustomStartupAllowed(Server $server, bool $allowed): void
    {
        self::write($server, ['custom_startup' => $allowed]);
    }

    /**
     * @return list<QuickCommand>
     */
    public static function quickCommands(Server $server): array
    {
        $raw = self::row($server)?->quick_commands;
        $decoded = is_string($raw) ? json_decode($raw, true) : null;

        return is_array($decoded) ? self::normalise($decoded) : [];
    }

    /**
     * @param  array<array-key, mixed>  $commands
     * @return list<QuickCommand>
     */
    public static function setQuickCommands(Server $server, array $commands): array
    {
        $commands = self::normalise($commands);
        self::write($server, ['quick_commands' => json_encode($commands, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);

        return $commands;
    }

    /**
     * @param  array<array-key, mixed>  $commands
     * @return list<QuickCommand>
     */
    private static function normalise(array $commands): array
    {
        $clean = [];
        foreach ($commands as $entry) {
            if (! is_array($entry) || ! is_string($entry['command'] ?? null)) {
                continue;
            }

            $command = mb_substr(mb_trim(str_replace("\r", '', $entry['command'])), 0, self::MAX_COMMAND);
            if ($command === '') {
                continue;
            }

            $label = is_string($entry['label'] ?? null) ? mb_trim($entry['label']) : '';
            $clean[] = [
                'label' => mb_substr($label !== '' ? $label : explode("\n", $command)[0], 0, self::MAX_LABEL),
                'command' => $command,
                'confirm' => (bool) ($entry['confirm'] ?? false),
            ];

            if (count($clean) >= self::MAX_QUICK_COMMANDS) {
                break;
            }
        }

        return $clean;
    }

    private static function row(Server $server): ?stdClass
    {
        $row = DB::table(self::TABLE)->where('server_id', $server->id)->first();

        return $row instanceof stdClass ? $row : null;
    }

    /** @param array<string, mixed> $values */
    private static function write(Server $server, array $values): void
    {
        DB::table(self::TABLE)->updateOrInsert(
            ['server_id' => $server->id],
            [...$values, 'updated_at' => now(), 'created_at' => self::row($server)?->created_at ?? now()],
        );
    }
}

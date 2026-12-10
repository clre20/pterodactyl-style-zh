<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Minecraft;

use Pterodactyl\Support\Scalar;

/**
 * Asks a Minecraft: Java Edition server for its status with the Server List Ping protocol (the
 * request the game's multiplayer screen makes): player counts, a sample of player names, the
 * version and the MOTD. Nothing has to be installed or enabled on the server for this to work.
 */
final class ServerListPing
{
    /** The largest status answer read; real ones are a few kilobytes, favicons included. */
    private const int MAX_RESPONSE_BYTES = 262_144;

    /**
     * @return array{players: array{online: int, max: int, sample: list<string>}, version: string, motd: string}|null
     *                                                                                                                null when the server did not answer in time
     */
    public function query(string $host, int $port, float $timeout = 1.0): ?array
    {
        if ($port < 1 || $port > 65535 || $host === '') {
            return null;
        }

        $address = filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) ? "[$host]" : $host;
        $socket = @stream_socket_client("tcp://$address:$port", $errno, $error, $timeout);
        if ($socket === false) {
            return null;
        }

        // One deadline for the whole exchange, so a server trickling bytes cannot hold the request.
        $deadline = microtime(true) + $timeout;

        try {
            $seconds = (int) $timeout;
            stream_set_timeout($socket, $seconds, (int) (($timeout - $seconds) * 1_000_000));

            // Handshake (packet 0x00): protocol version -1 ("tell me yours"), then next state 1 (status).
            $handshake = "\x00".$this->varInt(-1).$this->varInt(mb_strlen($host, '8bit')).$host.pack('n', $port).$this->varInt(1);
            // Followed by the status request: an empty packet 0x00.
            if (@fwrite($socket, $this->varInt(mb_strlen($handshake, '8bit')).$handshake."\x01\x00") === false) {
                return null;
            }

            if ($this->readVarInt($socket, $deadline) === null) {      // packet length
                return null;
            }
            if ($this->readVarInt($socket, $deadline) !== 0) {         // packet id
                return null;
            }
            $length = $this->readVarInt($socket, $deadline);           // JSON length
            if ($length === null || $length < 2 || $length > self::MAX_RESPONSE_BYTES) {
                return null;
            }

            $json = '';
            while (mb_strlen($json, '8bit') < $length) {
                if (microtime(true) > $deadline) {
                    return null;
                }
                $chunk = @fread($socket, max(1, min(8192, $length - mb_strlen($json, '8bit'))));
                if ($chunk === false || $chunk === '') {
                    return null;
                }
                $json .= $chunk;
            }
        } finally {
            fclose($socket);
        }

        $data = json_decode($json, true, 32);
        if (! is_array($data) || ! isset($data['players']) || ! is_array($data['players'])) {
            return null;
        }

        $sample = [];
        foreach (is_array($data['players']['sample'] ?? null) ? $data['players']['sample'] : [] as $player) {
            if (is_array($player) && isset($player['name']) && is_string($player['name'])) {
                $sample[] = mb_substr($this->stripFormatting($player['name']), 0, 32);
            }
        }

        $version = is_array($data['version'] ?? null) && is_string($data['version']['name'] ?? null) ? $data['version']['name'] : '';

        return [
            'players' => [
                'online' => max(0, Scalar::int($data['players']['online'] ?? 0)),
                'max' => max(0, Scalar::int($data['players']['max'] ?? 0)),
                'sample' => array_slice($sample, 0, 30),
            ],
            'version' => mb_substr($this->stripFormatting($version), 0, 64),
            'motd' => mb_substr(mb_trim($this->stripFormatting($this->flatten($data['description'] ?? '', 0))), 0, 256),
        ];
    }

    /**
     * The MOTD is either plain text or a chat component tree; reduce it to its text.
     */
    private function flatten(mixed $component, int $depth): string
    {
        if (is_string($component)) {
            return $component;
        }
        if (! is_array($component) || $depth > 8) {
            return '';
        }

        $text = isset($component['text']) && is_string($component['text']) ? $component['text'] : '';
        foreach (is_array($component['extra'] ?? null) ? $component['extra'] : [] as $child) {
            $text .= $this->flatten($child, $depth + 1);
        }

        return $text;
    }

    /** Removes the "§x" colour and style codes. */
    private function stripFormatting(string $text): string
    {
        return preg_replace('/§[0-9a-fk-orx]/iu', '', $text) ?? $text;
    }

    private function varInt(int $value): string
    {
        $value &= 0xFFFFFFFF;
        $out = '';
        do {
            $byte = $value & 0x7F;
            $value >>= 7;
            $out .= chr($value !== 0 ? $byte | 0x80 : $byte);
        } while ($value !== 0);

        return $out;
    }

    /**
     * @param  resource  $socket
     *
     * @phpstan-impure
     */
    private function readVarInt($socket, float $deadline): ?int
    {
        $value = 0;
        for ($i = 0; $i < 5; $i++) {
            if (microtime(true) > $deadline) {
                return null;
            }
            $byte = @fread($socket, 1);
            if ($byte === false || $byte === '') {
                return null;
            }
            $byte = ord($byte);
            $value |= ($byte & 0x7F) << (7 * $i);
            if (($byte & 0x80) === 0) {
                return $value;
            }
        }

        return null;
    }
}

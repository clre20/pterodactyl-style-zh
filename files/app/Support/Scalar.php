<?php

declare(strict_types=1);

namespace Pterodactyl\Support;

/**
 * Narrows loosely typed values (raw query rows, decoded JSON, cache payloads) to
 * scalars. Scalars and null convert exactly as a PHP cast would; anything else
 * (arrays, objects) falls back to the empty value instead of a cast warning.
 */
final class Scalar
{
    public static function int(mixed $value): int
    {
        return is_scalar($value) ? (int) $value : 0;
    }

    public static function nullableInt(mixed $value): ?int
    {
        return $value === null ? null : self::int($value);
    }

    public static function float(mixed $value): float
    {
        return is_scalar($value) ? (float) $value : 0.0;
    }

    public static function string(mixed $value): string
    {
        return is_scalar($value) ? (string) $value : '';
    }
}

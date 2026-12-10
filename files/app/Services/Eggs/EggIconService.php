<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Eggs;

use Pterodactyl\Models\Egg;

/**
 * The Font Awesome Free icon shown for every server that uses an egg. Admins type an icon
 * name ("cube"), class names ("fa-brands fa-discord", "fab fa-github") or paste the HTML
 * snippet copied from fontawesome.com; only names in the bundled Free index are accepted.
 *
 * The choice is stored on the egg as "<style>:<name>" (style is s, r or b) with an
 * optional "#rrggbb" colour. Eggs without a choice get an automatic icon in the client.
 */
final class EggIconService
{
    public const string COLOR_PATTERN = '/\A#[0-9a-fA-F]{6}\z/';

    /** @var array<string, array{0: string, 1: string}>|null name => [unicode hex, styles] */
    private static ?array $index = null;

    /**
     * Resolves admin input to an icon, or null when it does not name a Free icon.
     *
     * @return array{name: string, style: 's'|'r'|'b', glyph: string}|null
     */
    public function parse(string $input): ?array
    {
        $input = mb_strtolower(mb_substr($input, 0, 200));
        // From a pasted HTML snippet only the class list matters; the tag name "i" is itself an icon name.
        if (preg_match('/class\s*=\s*["\']([^"\']*)/', $input, $match) === 1) {
            $input = $match[1];
        }
        $tokens = preg_split('/[^a-z0-9-]+/', $input, -1, PREG_SPLIT_NO_EMPTY) ?: [];

        $style = null;
        $name = null;
        foreach (array_slice($tokens, 0, 16) as $token) {
            $token = (string) preg_replace('/^fa-/', '', $token);
            $style = match ($token) {
                'fas', 'solid' => 's',
                'far', 'regular' => 'r',
                'fab', 'brands' => 'b',
                default => $style,
            };
            if ($name === null && ! in_array($token, ['fa', 'fas', 'far', 'fab', 'solid', 'regular', 'brands'], true) && isset(self::index()[$token])) {
                $name = $token;
            }
        }

        return $name === null ? null : $this->resolve($name, $style);
    }

    /**
     * The icon saved on an egg, ready for the client, or null for the automatic icon.
     *
     * @return array{name: string, style: 's'|'r'|'b', glyph: string, color: string|null}|null
     */
    public function forEgg(Egg $egg): ?array
    {
        $stored = $egg->getAttribute('icon');
        if (! is_string($stored) || ! str_contains($stored, ':')) {
            return null;
        }

        [$style, $name] = explode(':', $stored, 2);
        $icon = $this->resolve($name, $style);
        if ($icon === null) {
            return null;
        }

        $color = $egg->getAttribute('icon_color');

        return $icon + ['color' => is_string($color) && preg_match(self::COLOR_PATTERN, $color) === 1 ? mb_strtolower($color) : null];
    }

    /**
     * Saves an icon on the egg. Returns false when the icon is not a Font Awesome Free icon.
     */
    public function save(Egg $egg, ?string $icon, ?string $color): bool
    {
        if ($icon === null || mb_trim($icon) === '') {
            $egg->forceFill(['icon' => null, 'icon_color' => null])->save();

            return true;
        }

        $parsed = $this->parse($icon);
        if ($parsed === null) {
            return false;
        }

        $egg->forceFill([
            'icon' => $parsed['style'].':'.$parsed['name'],
            'icon_color' => $color !== null && preg_match(self::COLOR_PATTERN, $color) === 1 ? mb_strtolower($color) : null,
        ])->save();

        return true;
    }

    /**
     * Font Awesome Free icon names: name => [unicode, available styles ("s", "r", "b")].
     *
     * @return array<string, array{0: string, 1: string}>
     */
    private static function index(): array
    {
        if (self::$index === null) {
            $decoded = json_decode((string) file_get_contents(__DIR__.'/fa-icons.json'), true);

            $index = [];
            foreach (is_array($decoded) ? $decoded : [] as $name => $entry) {
                // Names such as "0" decode to integer keys; isset() on the index treats them alike.
                if (is_array($entry) && is_string($entry[0] ?? null) && is_string($entry[1] ?? null) && $entry[1] !== '') {
                    $index[(string) $name] = [$entry[0], $entry[1]];
                }
            }

            self::$index = $index;
        }

        return self::$index;
    }

    /**
     * @return array{name: string, style: 's'|'r'|'b', glyph: string}|null
     */
    private function resolve(string $name, ?string $style): ?array
    {
        $entry = self::index()[$name] ?? null;
        if ($entry === null) {
            return null;
        }

        [$unicode, $styles] = $entry;
        // Use the requested style when the Free set has it, otherwise the first available one.
        $style = $style !== null && in_array($style, ['s', 'r', 'b'], true) && str_contains($styles, $style) ? $style : $styles[0];
        /** @var 's'|'r'|'b' $style */

        return ['name' => $name, 'style' => $style, 'glyph' => mb_chr((int) hexdec($unicode), 'UTF-8')];
    }
}

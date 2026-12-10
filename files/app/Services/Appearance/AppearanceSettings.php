<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Appearance;

use Illuminate\Contracts\Cache\Repository as CacheRepository;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Models\Setting;
use Pterodactyl\Services\Extensions\ExtensionSettingFiles;
use Pterodactyl\Services\Extensions\ExtensionSettingValueGuard;
use Throwable;

/**
 * Admin → Settings → Appearance: accent colours, login subtitle, footer text, the
 * announcement banner and the page/login background images.
 *
 * Everything is one JSON document in the settings table under self::KEY. It is read
 * directly rather than through SettingsServiceProvider so it also works when the panel
 * loads its settings from the environment only. Uploaded images are stored like the
 * panel logo: through ExtensionSettingFiles under the reserved id self::FILES, with a
 * content-sniffed type and a random server-generated name, and served from the
 * sandboxed /extension-files route.
 *
 * @phpstan-type AppearanceData array{
 *     preset: string,
 *     primary: string,
 *     secondary: string,
 *     login_subtitle: string,
 *     footer_text: string,
 *     announcement: array{enabled: bool, level: string, text: string},
 *     backgrounds: array{page: list<string>, login: list<string>},
 *     background_mode: string,
 *     background_interval: int,
 *     bounce: int,
 * }
 */
class AppearanceSettings
{
    public const string KEY = 'settings::pterodactyl:appearance';

    /** Background files live with the other setting files under this id, which no extension may take. */
    public const string FILES = 'panel-appearance';

    /** "theme" keeps the active theme's own colours; "custom" uses the stored primary/secondary. */
    public const string PRESET_THEME = 'theme';

    public const string PRESET_CUSTOM = 'custom';

    /** Accent presets: [primary, secondary]. */
    public const array PRESETS = [
        'indigo' => ['#6366f1', '#0ea5e9'],
        'violet' => ['#8b5cf6', '#ec4899'],
        'emerald' => ['#10b981', '#06b6d4'],
        'amber' => ['#f59e0b', '#ef4444'],
        'rose' => ['#f43f5e', '#f97316'],
        'sky' => ['#0ea5e9', '#22d3ee'],
    ];

    public const array ANNOUNCEMENT_LEVELS = ['info', 'success', 'warning', 'danger'];

    public const array BACKGROUND_MODES = ['random', 'slideshow'];

    public const array TARGETS = ['page', 'login'];

    public const int MAX_BACKGROUNDS = 8;

    public const int MAX_KILOBYTES = 4096;

    public const int MIN_WIDTH = 800;

    public const int MIN_HEIGHT = 450;

    public const int MIN_INTERVAL = 5;

    public const int MAX_INTERVAL = 3600;

    /** Animation bounce: 0 settles with no overshoot, 100 wobbles wildly (resources/scripts/lib/spring.ts). */
    public const int MIN_BOUNCE = 0;

    public const int MAX_BOUNCE = 100;

    public const int DEFAULT_BOUNCE = 40;

    public const int MAX_SUBTITLE = 60;

    public const int MAX_FOOTER = 120;

    public const int MAX_ANNOUNCEMENT = 300;

    /** Raster types only: SVG is never accepted as a background. */
    public const array MIMES = ['image/png', 'image/jpeg', 'image/webp'];

    private const string CACHE_KEY = 'pterodactyl:appearance';

    private const string LOCK_KEY = 'pterodactyl:appearance:write';

    private const string HEX = '/\A#[0-9a-f]{6}\z/';

    /** @var AppearanceData|null */
    private ?array $memo = null;

    public function __construct(private readonly ExtensionSettingFiles $files) {}

    /**
     * @return AppearanceData
     */
    public static function defaults(): array
    {
        return [
            'preset' => self::PRESET_THEME,
            'primary' => self::PRESETS['indigo'][0],
            'secondary' => self::PRESETS['indigo'][1],
            'login_subtitle' => '',
            'footer_text' => '',
            'announcement' => ['enabled' => false, 'level' => 'info', 'text' => ''],
            'backgrounds' => ['page' => [], 'login' => []],
            'background_mode' => 'random',
            'background_interval' => 30,
            'bounce' => self::DEFAULT_BOUNCE,
        ];
    }

    /**
     * The stored values, normalised: anything malformed falls back to its default.
     *
     * @return AppearanceData
     */
    public function all(): array
    {
        if ($this->memo !== null) {
            return $this->memo;
        }

        try {
            $raw = $this->cache()->rememberForever(self::CACHE_KEY, fn (): string => Setting::fetch(self::KEY) ?? '');
        } catch (QueryException) {
            // The settings table is unreachable (for example while installing): use the defaults.
            return self::defaults();
        }

        $decoded = $raw !== '' ? json_decode($raw, true) : null;

        return $this->memo = $this->normalize(is_array($decoded) ? $decoded : []);
    }

    /**
     * Saves the editable options; backgrounds are only changed through the upload/remove methods.
     *
     * @param  array{preset: string, primary: string, secondary: string, login_subtitle: ?string, footer_text: ?string, announcement_enabled: bool, announcement_level: string, announcement_text: ?string, background_mode: string, background_interval: int, bounce: int}  $input
     * @return AppearanceData
     */
    public function update(array $input): array
    {
        return $this->locked(function () use ($input): array {
            $current = $this->fresh();

            $current['preset'] = $input['preset'];
            $current['primary'] = mb_strtolower($input['primary']);
            $current['secondary'] = mb_strtolower($input['secondary']);
            $current['login_subtitle'] = mb_trim((string) $input['login_subtitle']);
            $current['footer_text'] = mb_trim((string) $input['footer_text']);
            $current['announcement'] = [
                'enabled' => $input['announcement_enabled'],
                'level' => $input['announcement_level'],
                'text' => mb_trim((string) $input['announcement_text']),
            ];
            $current['background_mode'] = $input['background_mode'];
            $current['background_interval'] = $input['background_interval'];
            $current['bounce'] = $input['bounce'];

            return $this->save($current);
        });
    }

    /**
     * Stores the uploaded images as additional backgrounds of the target.
     *
     * @param  list<UploadedFile>  $images
     * @return AppearanceData
     */
    public function addBackgrounds(string $target, array $images): array
    {
        $this->assertTarget($target);

        return $this->locked(function () use ($target, $images): array {
            $current = $this->fresh();
            $free = self::MAX_BACKGROUNDS - count($current['backgrounds'][$target]);
            if (count($images) > $free) {
                throw ValidationException::withMessages([
                    'images' => __('Up to :max backgrounds can be kept. Remove some before adding more.', ['max' => self::MAX_BACKGROUNDS]),
                ]);
            }

            foreach ($images as $image) {
                $this->assertDimensions($image);
            }

            $stored = [];

            try {
                foreach ($images as $image) {
                    $stored[] = $this->files->store(self::FILES, $image, self::MIMES, self::MAX_KILOBYTES);
                }

                return $this->save($this->withBackgrounds($current, $target, [...$current['backgrounds'][$target], ...$stored]));
            } catch (Throwable $throwable) {
                foreach ($stored as $name) {
                    rescue(fn () => $this->files->delete(self::FILES, $name), report: false);
                }

                throw $throwable;
            }
        });
    }

    /**
     * Removes one background of the target, or all of them when no name is given, and deletes the files.
     *
     * @return AppearanceData
     */
    public function removeBackgrounds(string $target, ?string $name = null): array
    {
        $this->assertTarget($target);

        return $this->locked(function () use ($target, $name): array {
            $current = $this->fresh();
            $existing = $current['backgrounds'][$target];
            $removed = $name === null ? $existing : array_values(array_intersect($existing, [$name]));
            if ($name !== null && $removed === []) {
                throw ValidationException::withMessages(['file' => __('The background could not be found.')]);
            }

            $saved = $this->save($this->withBackgrounds($current, $target, array_values(array_diff($existing, $removed))));

            foreach ($removed as $file) {
                rescue(fn () => $this->files->delete(self::FILES, $file), report: false);
            }

            return $saved;
        });
    }

    /**
     * What the admin settings page edits.
     *
     * @return array<string, mixed>
     */
    public function forAdmin(): array
    {
        $all = $this->all();

        return [
            'preset' => $all['preset'],
            'primary' => $all['primary'],
            'secondary' => $all['secondary'],
            'login_subtitle' => $all['login_subtitle'],
            'footer_text' => $all['footer_text'],
            'announcement_enabled' => $all['announcement']['enabled'],
            'announcement_level' => $all['announcement']['level'],
            'announcement_text' => $all['announcement']['text'],
            'background_mode' => $all['background_mode'],
            'background_interval' => $all['background_interval'],
            'bounce' => $all['bounce'],
            'backgrounds' => [
                'page' => $this->files($all['backgrounds']['page']),
                'login' => $this->files($all['backgrounds']['login']),
            ],
            'presets' => self::PRESETS,
            'limits' => [
                'max_backgrounds' => self::MAX_BACKGROUNDS,
                'max_kilobytes' => self::MAX_KILOBYTES,
                'min_width' => self::MIN_WIDTH,
                'min_height' => self::MIN_HEIGHT,
            ],
        ];
    }

    /**
     * The public values the SPA applies on boot (window.SiteConfiguration.appearance).
     * The announcement and page backgrounds are only for signed-in users.
     *
     * @return array{colors: array{primary: string, secondary: string}|null, loginSubtitle: string|null, footerText: string|null, announcement: array{id: string, level: string, text: string}|null, backgrounds: array{page: list<string>, login: list<string>, mode: string, interval: int}, bounce: int}
     */
    public function forClient(bool $authenticated): array
    {
        $all = $this->all();

        return [
            'colors' => $this->colors($all),
            'loginSubtitle' => $all['login_subtitle'] === '' ? null : $all['login_subtitle'],
            'footerText' => $all['footer_text'] === '' ? null : $all['footer_text'],
            'announcement' => $authenticated ? $this->announcement($all) : null,
            'backgrounds' => [
                'page' => $authenticated ? $this->urls($all['backgrounds']['page']) : [],
                'login' => $this->urls($all['backgrounds']['login']),
                'mode' => $all['background_mode'],
                'interval' => $all['background_interval'],
            ],
            // Not secret: guests get it too, so the login page moves like the rest of the panel.
            'bounce' => $all['bounce'],
        ];
    }

    /**
     * The accent colours the preset resolves to, or null when the active theme's own colours apply.
     *
     * @return array{primary: string, secondary: string}|null
     */
    public function accentColors(): ?array
    {
        return $this->colors($this->all());
    }

    /**
     * @param  AppearanceData  $all
     * @return array{primary: string, secondary: string}|null
     */
    private function colors(array $all): ?array
    {
        return match (true) {
            $all['preset'] === self::PRESET_THEME => null,
            $all['preset'] === self::PRESET_CUSTOM => ['primary' => $all['primary'], 'secondary' => $all['secondary']],
            default => ['primary' => self::PRESETS[$all['preset']][0], 'secondary' => self::PRESETS[$all['preset']][1]],
        };
    }

    /**
     * The id changes with the text and style, so dismissing one announcement does not hide the next.
     *
     * @param  AppearanceData  $all
     * @return array{id: string, level: string, text: string}|null
     */
    private function announcement(array $all): ?array
    {
        $announcement = $all['announcement'];
        if (! $announcement['enabled'] || $announcement['text'] === '') {
            return null;
        }

        return [
            'id' => mb_substr(hash('sha256', $announcement['level'].'|'.$announcement['text']), 0, 12),
            'level' => $announcement['level'],
            'text' => $announcement['text'],
        ];
    }

    /**
     * @param  list<string>  $names
     * @return list<string>
     */
    private function urls(array $names): array
    {
        return array_map(fn (string $name): string => ExtensionSettingFiles::url(self::FILES, $name), $names);
    }

    /**
     * @param  list<string>  $names
     * @return list<array{name: string, url: string}>
     */
    private function files(array $names): array
    {
        return array_map(fn (string $name): array => ['name' => $name, 'url' => ExtensionSettingFiles::url(self::FILES, $name)], $names);
    }

    /**
     * @param  array<mixed>  $stored
     * @return AppearanceData
     */
    private function normalize(array $stored): array
    {
        $values = self::defaults();
        $string = fn (mixed $value, int $max): string => is_string($value) ? mb_substr(mb_trim($value), 0, $max) : '';
        $hex = fn (mixed $value, string $default): string => is_string($value) && preg_match(self::HEX, mb_strtolower($value)) === 1 ? mb_strtolower($value) : $default;

        $preset = $stored['preset'] ?? null;
        if (is_string($preset) && ($preset === self::PRESET_THEME || $preset === self::PRESET_CUSTOM || isset(self::PRESETS[$preset]))) {
            $values['preset'] = $preset;
        }

        $values['primary'] = $hex($stored['primary'] ?? null, $values['primary']);
        $values['secondary'] = $hex($stored['secondary'] ?? null, $values['secondary']);
        $values['login_subtitle'] = $string($stored['login_subtitle'] ?? null, self::MAX_SUBTITLE);
        $values['footer_text'] = $string($stored['footer_text'] ?? null, self::MAX_FOOTER);

        $announcement = is_array($stored['announcement'] ?? null) ? $stored['announcement'] : [];
        $level = $announcement['level'] ?? null;
        $values['announcement'] = [
            'enabled' => ($announcement['enabled'] ?? false) === true,
            'level' => is_string($level) && in_array($level, self::ANNOUNCEMENT_LEVELS, true) ? $level : 'info',
            'text' => $string($announcement['text'] ?? null, self::MAX_ANNOUNCEMENT),
        ];

        $backgrounds = is_array($stored['backgrounds'] ?? null) ? $stored['backgrounds'] : [];
        foreach (self::TARGETS as $target) {
            $names = is_array($backgrounds[$target] ?? null) ? $backgrounds[$target] : [];
            $valid = array_filter($names, fn (mixed $name): bool => is_string($name) && ExtensionSettingValueGuard::fileReference($name) !== null);
            $values['backgrounds'][$target] = array_slice(array_values(array_unique($valid)), 0, self::MAX_BACKGROUNDS);
        }

        $mode = $stored['background_mode'] ?? null;
        $values['background_mode'] = is_string($mode) && in_array($mode, self::BACKGROUND_MODES, true) ? $mode : 'random';

        $interval = $stored['background_interval'] ?? null;
        if (is_int($interval)) {
            $values['background_interval'] = max(self::MIN_INTERVAL, min(self::MAX_INTERVAL, $interval));
        }

        $bounce = $stored['bounce'] ?? null;
        if (is_int($bounce)) {
            $values['bounce'] = max(self::MIN_BOUNCE, min(self::MAX_BOUNCE, $bounce));
        }

        return $values;
    }

    /**
     * The settings with one target's backgrounds replaced.
     *
     * @param  AppearanceData  $current
     * @param  list<string>  $names
     * @return AppearanceData
     */
    private function withBackgrounds(array $current, string $target, array $names): array
    {
        $current['backgrounds'] = $target === 'login'
            ? ['page' => $current['backgrounds']['page'], 'login' => $names]
            : ['page' => $names, 'login' => $current['backgrounds']['login']];

        return $current;
    }

    /**
     * Read from the database, not the cache, before changing anything.
     *
     * @return AppearanceData
     */
    private function fresh(): array
    {
        $raw = Setting::fetch(self::KEY);
        $decoded = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;

        return $this->normalize(is_array($decoded) ? $decoded : []);
    }

    /**
     * @param  AppearanceData  $values
     * @return AppearanceData
     */
    private function save(array $values): array
    {
        $values = $this->normalize($values);
        Setting::put(self::KEY, json_encode($values, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        $this->cache()->forget(self::CACHE_KEY);

        return $this->memo = $values;
    }

    /**
     * Serialises writes so two uploads cannot both pass the count check.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    private function locked(callable $callback): mixed
    {
        return Cache::lock(self::LOCK_KEY, 30)->block(10, $callback);
    }

    private function cache(): CacheRepository
    {
        return Cache::store();
    }

    private function assertTarget(string $target): void
    {
        throw_unless(in_array($target, self::TARGETS, true), ValidationException::withMessages(['target' => __('Invalid background target.')]));
    }

    private function assertDimensions(UploadedFile $image): void
    {
        $path = $image->getRealPath();
        $size = is_string($path) && $path !== '' ? @getimagesize($path) : false;
        if ($size === false) {
            throw ValidationException::withMessages(['images' => __('The image is corrupt or unreadable.')]);
        }

        if ($size[0] < self::MIN_WIDTH || $size[1] < self::MIN_HEIGHT) {
            throw ValidationException::withMessages([
                'images' => __('Background images must be at least :width × :height pixels.', ['width' => self::MIN_WIDTH, 'height' => self::MIN_HEIGHT]),
            ]);
        }
    }
}

<?php

declare(strict_types=1);

namespace Pterodactyl\Traits\Helpers;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Locale;

trait AvailableLanguages
{
    /**
     * Native display names that differ from what ICU reports for the bare language code
     * ("zh" is shipped as Traditional Chinese, which ICU would call just "中文").
     *
     * @var array<string, string>
     */
    private static array $languageDisplayNames = [
        'zh' => '繁體中文',
    ];

    /**
     * Return all the available languages on the Panel based on those
     * that are present in the language folder.
     *
     * @return array<string, string> language code mapped to its display name
     */
    public function getAvailableLanguages(bool $localize = false): array
    {
        $languages = [];
        // A language is offered when it has a folder of translation files or a JSON
        // translation file (resources/lang/zh.json), keyed by its language code.
        $codes = array_map(basename(...), array_filter(File::directories(resource_path('lang')), is_string(...)));
        foreach (array_filter(File::glob(resource_path('lang/*.json')) ?: [], is_string(...)) as $file) {
            $codes[] = basename($file, '.json');
        }

        foreach (array_unique(array_filter($codes, fn (string $code): bool => preg_match('/^[a-z]{2}(_[A-Z]{2})?$/', $code) === 1)) as $code) {
            if ($localize && isset(self::$languageDisplayNames[$code])) {
                $languages[$code] = self::$languageDisplayNames[$code];

                continue;
            }

            $value = Locale::getDisplayLanguage($code, $localize ? $code : 'en') ?: $code;
            $languages[$code] = Str::title($value);
        }

        return $languages;
    }
}

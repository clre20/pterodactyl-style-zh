<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Settings;

use Illuminate\Validation\Rule;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;
use Pterodactyl\Services\Appearance\AppearanceSettings;

class UpdateAppearanceSettingsRequest extends AdminApiRequest
{
    public function permissions(): array
    {
        return [Permissions::AdminSettingsUpdate];
    }

    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        $presets = [AppearanceSettings::PRESET_THEME, AppearanceSettings::PRESET_CUSTOM, ...array_keys(AppearanceSettings::PRESETS)];

        return [
            'preset' => ['required', 'string', Rule::in($presets)],
            'primary' => ['required', 'string', 'regex:/\A#[0-9a-fA-F]{6}\z/'],
            'secondary' => ['required', 'string', 'regex:/\A#[0-9a-fA-F]{6}\z/'],
            'login_subtitle' => ['present', 'nullable', 'string', 'max:'.AppearanceSettings::MAX_SUBTITLE],
            'footer_text' => ['present', 'nullable', 'string', 'max:'.AppearanceSettings::MAX_FOOTER],
            'announcement_enabled' => ['required', 'boolean'],
            'announcement_level' => ['required', 'string', Rule::in(AppearanceSettings::ANNOUNCEMENT_LEVELS)],
            'announcement_text' => ['present', 'nullable', 'string', 'max:'.AppearanceSettings::MAX_ANNOUNCEMENT, 'required_if_accepted:announcement_enabled'],
            'background_mode' => ['required', 'string', Rule::in(AppearanceSettings::BACKGROUND_MODES)],
            'background_interval' => ['required', 'integer', 'min:'.AppearanceSettings::MIN_INTERVAL, 'max:'.AppearanceSettings::MAX_INTERVAL],
            'bounce' => ['required', 'integer', 'min:'.AppearanceSettings::MIN_BOUNCE, 'max:'.AppearanceSettings::MAX_BOUNCE],
        ];
    }

    public function attributes(): array
    {
        return [
            'preset' => __('Theme Colour'),
            'primary' => __('Primary colour'),
            'secondary' => __('Secondary colour'),
            'login_subtitle' => __('Login page subtitle'),
            'footer_text' => __('Footer text'),
            'announcement_enabled' => __('Announcement'),
            'announcement_level' => __('Style'),
            'announcement_text' => __('Message'),
            'background_mode' => __('When there are several backgrounds'),
            'background_interval' => __('Slideshow interval (seconds)'),
            'bounce' => __('Animation bounce'),
        ];
    }

    /**
     * @return array{preset: string, primary: string, secondary: string, login_subtitle: ?string, footer_text: ?string, announcement_enabled: bool, announcement_level: string, announcement_text: ?string, background_mode: string, background_interval: int, bounce: int}
     */
    public function normalize(): array
    {
        $text = fn (string $key): ?string => $this->filled($key) ? $this->string($key)->toString() : null;

        return [
            'preset' => $this->string('preset')->toString(),
            'primary' => $this->string('primary')->toString(),
            'secondary' => $this->string('secondary')->toString(),
            'login_subtitle' => $text('login_subtitle'),
            'footer_text' => $text('footer_text'),
            'announcement_enabled' => $this->boolean('announcement_enabled'),
            'announcement_level' => $this->string('announcement_level')->toString(),
            'announcement_text' => $text('announcement_text'),
            'background_mode' => $this->string('background_mode')->toString(),
            'background_interval' => $this->integer('background_interval'),
            'bounce' => $this->integer('bounce'),
        ];
    }
}

<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Settings;

use Illuminate\Http\UploadedFile;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;
use Pterodactyl\Services\Appearance\AppearanceSettings;

class UploadAppearanceBackgroundsRequest extends AdminApiRequest
{
    public function permissions(): array
    {
        return [Permissions::AdminSettingsUpdate];
    }

    /**
     * The outer bound of an upload; the type is checked again against the content when it is stored.
     *
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'images' => ['required', 'array', 'min:1', 'max:'.AppearanceSettings::MAX_BACKGROUNDS],
            'images.*' => ['required', 'file', 'mimes:png,jpg,jpeg,webp', 'max:'.AppearanceSettings::MAX_KILOBYTES],
        ];
    }

    public function attributes(): array
    {
        return ['images' => __('Background images'), 'images.*' => __('Background image')];
    }

    /**
     * @return list<UploadedFile>
     */
    public function images(): array
    {
        $files = $this->file('images');

        return is_array($files) ? array_values($files) : [];
    }
}

<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Settings;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Subgroup;
use Knuckles\Scribe\Attributes\UrlParam;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Settings\DeleteAppearanceBackgroundRequest;
use Pterodactyl\Http\Requests\Api\Admin\Settings\GetSettingsRequest;
use Pterodactyl\Http\Requests\Api\Admin\Settings\UpdateAppearanceSettingsRequest;
use Pterodactyl\Http\Requests\Api\Admin\Settings\UploadAppearanceBackgroundsRequest;
use Pterodactyl\Services\Appearance\AppearanceSettings;

/**
 * Appearance settings: accent colours, login subtitle, footer text, the announcement
 * banner and background images. Unlike the other settings these are kept even when
 * the panel loads its configuration from the environment only.
 */
#[Group('Admin API', 'Root administrator endpoints for managing panel configuration and resources.')]
#[Subgroup('Settings', 'View and update global panel settings.')]
class AppearanceController extends AdminApiController
{
    public function __construct(private readonly AppearanceSettings $appearance) {}

    #[Endpoint('Get appearance settings', 'Returns the appearance settings, including uploaded background images.')]
    public function show(GetSettingsRequest $request): JsonResponse
    {
        return $this->respond();
    }

    #[Endpoint('Update appearance settings', 'Updates the theme colours, login subtitle, footer text, announcement, background rotation and animation bounce.')]
    public function update(UpdateAppearanceSettingsRequest $request): JsonResponse
    {
        $this->appearance->update($request->normalize());

        return $this->respond();
    }

    #[Endpoint('Upload backgrounds', 'Adds PNG, JPEG or WebP images to the page or login backgrounds, up to 8 per target.')]
    #[UrlParam('target', 'string', 'Either "page" or "login".', example: 'login')]
    #[BodyParam('images', 'file[]', 'Images of at most 4 MiB and at least 800 × 450 pixels each.', required: true)]
    public function storeBackgrounds(UploadAppearanceBackgroundsRequest $request, string $target): JsonResponse
    {
        $this->appearance->addBackgrounds($target, $request->images());

        return $this->respond();
    }

    #[Endpoint('Delete backgrounds', 'Deletes one background of the target, or all of them when no file is given.')]
    #[UrlParam('target', 'string', 'Either "page" or "login".', example: 'login')]
    public function destroyBackground(DeleteAppearanceBackgroundRequest $request, string $target, ?string $file = null): JsonResponse
    {
        $this->appearance->removeBackgrounds($target, $file);

        return $this->respond();
    }

    private function respond(): JsonResponse
    {
        return new JsonResponse([
            'settings' => $this->appearance->forAdmin(),
            // What the SPA applies, so the admin sees a change without reloading.
            'public' => $this->appearance->forClient(authenticated: true),
        ]);
    }
}

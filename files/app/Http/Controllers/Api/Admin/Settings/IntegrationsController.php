<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Settings;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Settings\GetSettingsRequest;
use Pterodactyl\Http\Requests\Api\Admin\Settings\UpdateIntegrationsRequest;
use Pterodactyl\Services\Minecraft\CurseForge;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Admin → Settings → Integrations (pterodactyl-style-zh): the CurseForge API key that lets users
 * find mods and plugins on CurseForge. The key itself is never sent back.
 */
class IntegrationsController extends AdminApiController
{
    public function show(GetSettingsRequest $request): JsonResponse
    {
        return new JsonResponse(['curseforge' => ['configured' => CurseForge::enabled()]]);
    }

    public function update(UpdateIntegrationsRequest $request): JsonResponse
    {
        $key = mb_trim($request->string('curseforge_key')->toString());
        throw_if($key !== '' && ! CurseForge::check($key), HttpException::class, Response::HTTP_UNPROCESSABLE_ENTITY, __('CurseForge did not accept this API key.'));

        CurseForge::setKey($key);
        Activity::event('admin:settings.curseforge')->property('enabled', $key !== '')->log();

        return new JsonResponse(['curseforge' => ['configured' => $key !== '']]);
    }
}

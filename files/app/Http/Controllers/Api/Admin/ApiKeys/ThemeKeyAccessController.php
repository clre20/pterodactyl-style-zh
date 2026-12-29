<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\ApiKeys;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Services\Acl\Api\AdminAcl;
use Pterodactyl\Services\Acl\ApiKeyScopes;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Admin → API keys (pterodactyl-style-zh): an application key's read and write access to the
 * theme's own admin resources — usage statistics, quotas, appearance and the servers' theme options.
 */
class ThemeKeyAccessController extends AdminApiController
{
    public function show(string $identifier): JsonResponse
    {
        return new JsonResponse(['access' => ApiKeyScopes::admin($this->key($identifier)), 'resources' => ApiKeyScopes::ADMIN_RESOURCES]);
    }

    public function update(Request $request, string $identifier): JsonResponse
    {
        $key = $this->key($identifier);
        $levels = [AdminAcl::NONE, AdminAcl::READ, AdminAcl::READ | AdminAcl::WRITE];
        $request->validate(collect(ApiKeyScopes::ADMIN_RESOURCES)->mapWithKeys(fn (string $resource): array => [
            "access.$resource" => ['sometimes', 'integer', 'in:'.implode(',', $levels)],
        ])->all());

        $access = $request->input('access');
        ApiKeyScopes::setAdmin($key, is_array($access) ? array_map('intval', $access) : []);

        Activity::event('admin:api-key.theme-access')->subject($key)->property(['identifier' => $key->identifier])->log();

        return new JsonResponse(['access' => ApiKeyScopes::admin($key)]);
    }

    private function key(string $identifier): ApiKey
    {
        return ApiKey::query()->where('key_type', ApiKey::TYPE_APPLICATION)->where('identifier', $identifier)->first()
            ?? throw new NotFoundHttpException(__('That API key does not exist.'));
    }
}

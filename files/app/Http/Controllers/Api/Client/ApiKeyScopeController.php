<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Acl\ApiKeyScopes;
use Pterodactyl\Services\Servers\SubuserPermissionCatalog;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Account → API keys (pterodactyl-style-zh): limiting a key to some servers and some of the server
 * permissions. Only the signed-in browser can change the limits; a key could otherwise lift its own.
 */
class ApiKeyScopeController extends ClientApiController
{
    /**
     * Every key's limits, the servers it can be limited to and the permissions to pick from.
     */
    public function index(Request $request, SubuserPermissionCatalog $catalog): JsonResponse
    {
        $user = $this->sessionUser($request);

        $scopes = [];
        foreach ($user->apiKeys()->where('key_type', ApiKey::TYPE_ACCOUNT)->get() as $key) {
            $scopes[$key->identifier] = ApiKeyScopes::scope($key);
        }

        return new JsonResponse([
            'scopes' => (object) $scopes,
            'servers' => $this->accessibleServers($user)->map(fn (Server $server): array => [
                'uuid' => $server->uuid,
                'identifier' => $server->uuidShort,
                'name' => $server->name,
            ])->values(),
            'permissions' => $catalog->groups()->map(fn (array $group, string $name): array => [
                'name' => $name,
                'description' => $group['description'],
                'keys' => collect($group['keys'])->map(fn (string $description, string $key): array => [
                    'key' => "$name.$key",
                    'description' => $description,
                ])->values(),
            ])->values(),
        ]);
    }

    public function update(Request $request, SubuserPermissionCatalog $catalog, string $identifier): JsonResponse
    {
        $user = $this->sessionUser($request);
        $key = $user->apiKeys()->where('key_type', ApiKey::TYPE_ACCOUNT)->where('identifier', $identifier)->first()
            ?? throw new NotFoundHttpException(__('That API key does not exist.'));

        $request->validate([
            'servers' => ['present', 'nullable', 'array', 'max:500'],
            'servers.*' => ['string', 'uuid'],
            'permissions' => ['present', 'nullable', 'array', 'max:200'],
            'permissions.*' => ['string', 'max:100'],
        ]);

        $servers = $request->input('servers');
        if (is_array($servers)) {
            $allowed = $this->accessibleServers($user)->pluck('uuid')->all();
            throw_if(array_diff($servers, $allowed) !== [], HttpException::class, 422, __('A key can only be limited to servers you can use.'));
        }

        $permissions = $request->input('permissions');
        if (is_array($permissions)) {
            $known = $catalog->keys();
            $groups = $catalog->groups()->keys()->map(fn (string $group): string => "$group.*")->all();
            throw_if(array_diff($permissions, [...$known, ...$groups]) !== [], HttpException::class, 422, __('One of the permissions does not exist.'));
        }

        ApiKeyScopes::setScope($key, is_array($servers) ? $servers : null, is_array($permissions) ? $permissions : null);

        Activity::event('user:api-key.scope')
            ->subject($key)
            ->property([
                'identifier' => $key->identifier,
                'servers' => is_array($servers) ? count($servers) : 'all',
                'permissions' => is_array($permissions) ? count($permissions) : 'all',
            ])
            ->log();

        return new JsonResponse(['scope' => ApiKeyScopes::scope($key)]);
    }

    /** The user, signed in through the browser; API keys cannot read or change key limits. */
    private function sessionUser(Request $request): User
    {
        $user = $request->user();
        throw_unless($user instanceof User, AccessDeniedHttpException::class);
        throw_if($user->currentAccessToken() instanceof ApiKey, AccessDeniedHttpException::class, __('API key limits can only be changed from the panel, not with an API key.'));

        return $user;
    }

    /** @return \Illuminate\Support\Collection<int, Server> */
    private function accessibleServers(User $user): \Illuminate\Support\Collection
    {
        return Server::query()
            ->where('owner_id', $user->id)
            ->orWhereHas('subusers', fn ($query) => $query->where('user_id', $user->id))
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'uuid', 'uuidShort', 'name']);
    }
}

<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Api\Client\Server;

use Closure;
use Illuminate\Http\Request;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Acl\ApiKeyScopes;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Keeps an account API key that is limited to some servers off every other server
 * (pterodactyl-style-zh). It answers as if the server did not exist, as the panel does for a
 * server the user has no access to.
 */
final class EnforceApiKeyScope
{
    /** @param Closure(Request): Response $next */
    public function handle(Request $request, Closure $next): Response
    {
        $server = $request->route()?->parameter('server');
        $user = $request->user();

        if ($server instanceof Server && $user instanceof User) {
            $scope = ApiKeyScopes::current($user);

            throw_if($scope !== null && ! ApiKeyScopes::allowsServer($scope, $server), NotFoundHttpException::class, __('The requested resource was not found for this server.'));
        }

        return $next($request);
    }
}

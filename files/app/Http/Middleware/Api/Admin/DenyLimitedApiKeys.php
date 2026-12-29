<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Api\Admin;

use Closure;
use Illuminate\Http\Request;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Acl\ApiKeyScopes;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/**
 * An administrator's account key that was limited to some servers or permissions is kept out of
 * the admin API (pterodactyl-style-zh); the limits would mean nothing there.
 */
final class DenyLimitedApiKeys
{
    /** @param Closure(Request): Response $next */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        throw_if($user instanceof User && ApiKeyScopes::current($user) !== null, AccessDeniedHttpException::class, __('This API key is limited to some servers or permissions, so it cannot use the admin API.'));

        return $next($request);
    }
}

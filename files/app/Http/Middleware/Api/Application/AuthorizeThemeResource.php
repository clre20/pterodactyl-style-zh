<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Api\Application;

use Closure;
use Illuminate\Http\Request;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Services\Acl\Api\AdminAcl;
use Pterodactyl\Services\Acl\ApiKeyScopes;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/**
 * Applies an application key's access to one of pterodactyl-style-zh's admin resources, given as
 * the middleware parameter: reading for GET and HEAD, writing for anything else.
 */
final class AuthorizeThemeResource
{
    /** @param Closure(Request): Response $next */
    public function handle(Request $request, Closure $next, string $resource): Response
    {
        $token = $request->user()?->currentAccessToken();

        if ($token instanceof ApiKey && $token->key_type === ApiKey::TYPE_APPLICATION) {
            $action = in_array($request->getMethod(), ['GET', 'HEAD', 'OPTIONS'], true) ? AdminAcl::READ : AdminAcl::WRITE;

            throw_unless(ApiKeyScopes::adminAllows($token, $resource, $action), AccessDeniedHttpException::class, 'This API key does not have permission to access this resource.');
        }

        return $next($request);
    }
}

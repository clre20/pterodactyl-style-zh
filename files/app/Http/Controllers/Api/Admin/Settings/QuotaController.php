<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Settings;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Settings\GetSettingsRequest;
use Pterodactyl\Http\Requests\Api\Admin\Settings\UpdateQuotaSettingsRequest;
use Pterodactyl\Http\Requests\Api\Admin\Users\GetUserRequest;
use Pterodactyl\Http\Requests\Api\Admin\Users\UpdateUserQuotaRequest;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Tag;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Quotas\Quota;

/**
 * Admin → Settings → Quotas: turn self-service servers on or off and set the default quota,
 * and Admin → Users → (user) for one user's own quota (pterodactyl-style-zh).
 */
class QuotaController extends AdminApiController
{
    /**
     * The switch, the default quota, and the nodes and eggs to choose from.
     */
    public function index(GetSettingsRequest $request): JsonResponse
    {
        return new JsonResponse([
            'enabled' => Quota::enabled(),
            'defaults' => Quota::defaults(),
            'minimum' => Quota::MINIMUM,
            ...$this->options(),
        ]);
    }

    public function update(UpdateQuotaSettingsRequest $request): Response
    {
        $data = $request->validated();

        Quota::setEnabled((bool) $data['enabled']);
        Quota::setDefaults([
            ...array_intersect_key($data, array_flip(Quota::RESOURCES)),
            'nodes' => $data['nodes'] ?? [],
            'eggs' => $data['eggs'] ?? [],
        ]);

        return $this->returnNoContent();
    }

    /**
     * The user's own quota as stored, what applies to them, and what they use now.
     */
    public function showUser(GetUserRequest $request, User $user): JsonResponse
    {
        return new JsonResponse([
            'enabled' => Quota::enabled(),
            'overrides' => Quota::overrides($user),
            'defaults' => Quota::defaults(),
            'limits' => Quota::limits($user),
            'usage' => Quota::usage($user),
            ...$this->options(),
        ]);
    }

    public function updateUser(UpdateUserQuotaRequest $request, User $user): JsonResponse
    {
        $data = $request->validated();

        Quota::setOverrides($user, [
            ...array_intersect_key($data, array_flip(Quota::RESOURCES)),
            'nodes' => $data['nodes'] ?? null,
            'eggs' => $data['eggs'] ?? null,
        ]);

        return new JsonResponse([
            'overrides' => Quota::overrides($user),
            'limits' => Quota::limits($user),
            'usage' => Quota::usage($user),
        ]);
    }

    /**
     * @return array{nodes: list<array<string, mixed>>, eggs: list<array<string, mixed>>}
     */
    private function options(): array
    {
        $nodes = Node::query()->with('location')->orderBy('name')->limit(Quota::LIST_LIMIT)->get();
        $eggs = Egg::query()->with('tags')->orderBy('name')->limit(Quota::LIST_LIMIT)->get();

        return [
            'nodes' => array_values($nodes->map(fn (Node $node): array => [
                'id' => $node->id,
                'name' => $node->name,
                'location' => $node->location->long ?: $node->location->short,
            ])->all()),
            'eggs' => array_values($eggs->map(fn (Egg $egg): array => [
                'id' => $egg->id,
                'name' => $egg->name,
                'tags' => $egg->tags->map(fn (Tag $tag): string => $tag->effectiveName())->values()->all(),
            ])->all()),
        ];
    }
}

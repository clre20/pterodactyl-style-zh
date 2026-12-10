<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Eggs;

use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response as ScribeResponse;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Eggs\GetEggRequest;
use Pterodactyl\Http\Requests\Api\Admin\Eggs\PreviewEggIconRequest;
use Pterodactyl\Http\Requests\Api\Admin\Eggs\UpdateEggIconRequest;
use Pterodactyl\Models\Egg;
use Pterodactyl\Services\Eggs\EggIconService;

/**
 * The Font Awesome Free icon shown for every server that uses an egg.
 */
#[Group('Admin API', 'Root administrator endpoints for managing panel configuration and resources.')]
#[Subgroup('Eggs', 'Create and manage server egg definitions.')]
class EggIconController extends AdminApiController
{
    private const array ICON_EXAMPLE = [
        'icon' => ['name' => 'cube', 'style' => 's', 'glyph' => "\u{f1b2}", 'color' => '#6ee7b7'],
    ];

    public function __construct(private readonly EggIconService $icons) {}

    /**
     * Show the icon chosen for an egg.
     */
    #[Endpoint('Get egg server icon', 'Returns the Font Awesome icon chosen for servers using the egg, or null for the automatic icon.')]
    #[ScribeResponse(self::ICON_EXAMPLE, description: 'Icon returned.')]
    public function show(GetEggRequest $request, Egg $egg): JsonResponse
    {
        return new JsonResponse(['icon' => $this->icons->forEgg($egg)]);
    }

    /**
     * Resolve admin input to an icon for the live preview.
     */
    #[Endpoint('Preview egg server icon', 'Resolves an icon name or Font Awesome HTML snippet to a Free icon, or null.')]
    #[ScribeResponse(self::ICON_EXAMPLE, description: 'Icon resolved.')]
    public function preview(PreviewEggIconRequest $request): JsonResponse
    {
        $icon = $request->validated('icon');

        return new JsonResponse(['icon' => is_string($icon) ? $this->icons->parse($icon) : null]);
    }

    /**
     * Update the icon chosen for an egg. An empty icon restores the automatic icon.
     */
    #[Endpoint('Update egg server icon', 'Sets the Font Awesome Free icon and optional colour shown for servers using the egg.')]
    #[ScribeResponse(self::ICON_EXAMPLE, description: 'Icon updated.')]
    public function update(UpdateEggIconRequest $request, Egg $egg): JsonResponse
    {
        $icon = $request->validated('icon');
        $color = $request->validated('color');

        $this->icons->save($egg, is_string($icon) ? $icon : null, is_string($color) ? $color : null);

        Activity::event('admin:egg.update')
            ->subject($egg)
            ->property('name', $egg->name)
            ->property('icon', $egg->getAttribute('icon'))
            ->log();

        return new JsonResponse(['icon' => $this->icons->forEgg($egg)]);
    }
}

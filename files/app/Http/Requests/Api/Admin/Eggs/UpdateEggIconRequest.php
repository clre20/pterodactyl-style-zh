<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Eggs;

use Closure;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;
use Pterodactyl\Services\Eggs\EggIconService;

class UpdateEggIconRequest extends AdminApiRequest
{
    public function permissions(): array
    {
        return [Permissions::AdminEggsUpdate];
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'icon' => [
                'present',
                'nullable',
                'string',
                'max:200',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if (is_string($value) && mb_trim($value) !== '' && app(EggIconService::class)->parse($value) === null) {
                        $fail(__('":icon" is not a Font Awesome Free icon. Copy the name from fontawesome.com, for example "cube" or "fa-solid fa-cube".', ['icon' => mb_substr($value, 0, 60)]));
                    }
                },
            ],
            'color' => ['present', 'nullable', 'string', 'regex:'.EggIconService::COLOR_PATTERN],
        ];
    }
}

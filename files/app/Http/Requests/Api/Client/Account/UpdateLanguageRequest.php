<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Client\Account;

use Pterodactyl\Actions\Users\CreateUser;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;

class UpdateLanguageRequest extends ClientApiRequest
{
    /**
     * The language must be one the panel has translations for.
     *
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'language' => ['required', ...CreateUser::rules($this->user())['language']],
        ];
    }
}

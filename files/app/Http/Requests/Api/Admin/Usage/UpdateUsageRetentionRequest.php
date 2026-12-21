<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Usage;

use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;
use Pterodactyl\Services\Usage\UsageRetention;

/**
 * The usage retention is root administrator only, like the usage statistics themselves.
 */
class UpdateUsageRetentionRequest extends AdminApiRequest
{
    public function permissions(): array
    {
        return [];
    }

    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'hourly_days' => ['required', 'integer', 'min:'.UsageRetention::MIN_HOURLY_DAYS, 'max:'.UsageRetention::MAX_HOURLY_DAYS],
            'daily_auto_delete' => ['required', 'boolean'],
            'daily_days' => ['required', 'integer', 'min:'.UsageRetention::MIN_DAILY_DAYS, 'max:'.UsageRetention::MAX_DAILY_DAYS],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'hourly_days' => __('Hourly detail retention'),
            'daily_auto_delete' => __('Delete expired data automatically'),
            'daily_days' => __('Daily summary retention'),
        ];
    }

    /**
     * @return array{hourly_days: int, daily_auto_delete: bool, daily_days: int}
     */
    public function normalize(): array
    {
        return [
            'hourly_days' => $this->integer('hourly_days'),
            'daily_auto_delete' => $this->boolean('daily_auto_delete'),
            'daily_days' => $this->integer('daily_days'),
        ];
    }
}

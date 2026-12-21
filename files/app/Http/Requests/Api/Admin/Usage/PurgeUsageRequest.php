<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Usage;

use Carbon\CarbonImmutable;
use Illuminate\Validation\Rule;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;
use Pterodactyl\Services\Usage\UsagePurge;

/**
 * Deleting recorded usage is root administrator only, like reading it. A deletion that is
 * not a dry run must say `confirm: true`, so a request built for a preview can never delete.
 */
class PurgeUsageRequest extends AdminApiRequest
{
    public const array SCOPES = ['all', 'node', 'server'];

    public const array PERIODS = ['all', 'before', 'range'];

    public const array GRANULARITIES = ['hourly', 'daily', 'both'];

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
            'scope' => ['required', 'string', Rule::in(self::SCOPES)],
            // Ids are not checked against live rows: deleted nodes and servers keep their history.
            'id' => ['exclude_if:scope,all', 'required', 'integer', 'min:1', 'max:4294967295'],
            'include_servers' => ['sometimes', 'boolean'],
            'period' => ['required', 'string', Rule::in(self::PERIODS)],
            'before' => ['exclude_unless:period,before', 'required', 'date_format:Y-m-d'],
            'from' => ['exclude_unless:period,range', 'required', 'date_format:Y-m-d'],
            'to' => ['exclude_unless:period,range', 'required', 'date_format:Y-m-d', 'after_or_equal:from'],
            'granularity' => ['required', 'string', Rule::in(self::GRANULARITIES)],
            'dry_run' => ['sometimes', 'boolean'],
            'confirm' => ['exclude_if:dry_run,true', 'exclude_if:dry_run,1', 'accepted'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'scope' => __('What to delete'),
            'id' => __('Node or server'),
            'period' => __('Time span'),
            'before' => __('Before'),
            'from' => __('Start date'),
            'to' => __('End date'),
            'granularity' => __('Data'),
            'confirm' => __('Confirmation'),
        ];
    }

    public function dryRun(): bool
    {
        return $this->boolean('dry_run');
    }

    public function purge(): UsagePurge
    {
        /** @var 'all'|'node'|'server' $scope */
        $scope = $this->string('scope')->toString();
        $period = $this->string('period')->toString();
        $granularity = $this->string('granularity')->toString();

        [$from, $until] = match ($period) {
            'before' => [null, self::day($this->string('before')->toString())],
            'range' => [self::day($this->string('from')->toString()), self::day($this->string('to')->toString())->addDay()],
            default => [null, null],
        };

        return new UsagePurge(
            scope: $scope,
            id: $scope === 'all' ? null : $this->integer('id'),
            includeServers: $scope === 'node' && $this->boolean('include_servers'),
            from: $from,
            until: $until,
            hourly: $granularity !== 'daily',
            daily: $granularity !== 'hourly',
        );
    }

    /**
     * The start of a validated Y-m-d day in the panel timezone.
     */
    private static function day(string $value): CarbonImmutable
    {
        return CarbonImmutable::createFromFormat('!Y-m-d', $value) ?: CarbonImmutable::today();
    }
}

<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Admin\Usage;

use Carbon\CarbonImmutable;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use Pterodactyl\Http\Requests\Api\Admin\AdminApiRequest;
use Pterodactyl\Services\Usage\UsageRange;
use Pterodactyl\Services\Usage\UsageReport;

/**
 * Usage statistics are root administrator only; no finer permission grants them.
 */
class GetUsageRequest extends AdminApiRequest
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
            'range' => ['sometimes', 'string', Rule::in(UsageRange::PRESETS)],
            'from' => ['required_if:range,custom', 'nullable', 'date_format:Y-m-d'],
            'to' => ['required_if:range,custom', 'nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'type' => ['sometimes', 'string', Rule::in(['servers', 'nodes'])],
            'sort' => ['sometimes', 'string', Rule::in(array_merge(array_keys(UsageReport::SORTS), array_map(fn (string $sort): string => "-$sort", array_keys(UsageReport::SORTS))))],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:500'],
            // Narrow a report to one node or one server; ids are not checked against live rows, so deleted ones work.
            'node' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:4294967295', 'prohibits:server'],
            'server' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:4294967295', 'prohibits:node'],
            'search' => ['sometimes', 'nullable', 'string', 'max:191'],
        ];
    }

    /**
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty() || $this->input('range') !== 'custom') {
                    return;
                }

                $from = CarbonImmutable::createFromFormat('!Y-m-d', $this->string('from')->toString());
                $to = CarbonImmutable::createFromFormat('!Y-m-d', $this->string('to')->toString());
                if (! $from || ! $to) {
                    return;
                }

                $max = max(1, config()->integer('usage.max_range_days', 731));
                if ($from->diffInDays($to, true) + 1 > $max) {
                    $validator->errors()->add('to', __('The date range may not be longer than :days days.', ['days' => $max]));
                }

                if ($from->greaterThan(CarbonImmutable::now()->startOfDay())) {
                    $validator->errors()->add('from', __('The date range may not start in the future.'));
                }
            },
        ];
    }

    public function usageRange(): UsageRange
    {
        return UsageRange::make(
            $this->string('range', 'today')->toString(),
            $this->optionalString('from'),
            $this->optionalString('to'),
        );
    }

    /** @return array{0: string, 1: 'asc'|'desc'} */
    public function sorting(): array
    {
        $sort = $this->string('sort', '-cpu_avg')->toString();

        return str_starts_with($sort, '-') ? [mb_substr($sort, 1), 'desc'] : [$sort, 'asc'];
    }

    /** @return 'servers'|'nodes' */
    public function rankingType(): string
    {
        return $this->input('type') === 'nodes' ? 'nodes' : 'servers';
    }

    /**
     * The node or server the report is narrowed to, if any.
     *
     * @return array{0: 'node'|'server', 1: int}|null
     */
    public function filter(): ?array
    {
        foreach (['node', 'server'] as $subject) {
            if ($this->filled($subject)) {
                return [$subject, $this->integer($subject)];
            }
        }

        return null;
    }

    private function optionalString(string $key): ?string
    {
        $value = $this->input($key);

        return is_string($value) ? $value : null;
    }
}

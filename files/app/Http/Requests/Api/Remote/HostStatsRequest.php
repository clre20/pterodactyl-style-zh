<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Remote;

use Illuminate\Validation\Validator;
use Pterodactyl\Http\Requests\Api\ApiRequest;
use Pterodactyl\Models\Node;
use Pterodactyl\Services\Nodes\HostStatsStore;

/**
 * One reading of the host stats agent. Only the validated keys are stored, and every
 * list is bounded, so a node cannot grow its cache entry beyond a few kilobytes.
 */
class HostStatsRequest extends ApiRequest
{
    /** Readings may race between the used and total figures; a little over is tolerated. */
    private const float USED_TOLERANCE = 1.05;

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return ValidationRules
     */
    public function rules(): array
    {
        return [
            'version' => ['required', 'integer', 'in:1'],
            'agent' => ['sometimes', 'nullable', 'string', 'max:32'],
            'cpu' => ['required', 'array'],
            'cpu.model' => ['sometimes', 'nullable', 'string', 'max:'.HostStatsStore::MAX_MODEL_LENGTH],
            'cpu.average' => ['required', 'numeric', 'between:0,100'],
            'cpu.cores' => ['required', 'array', 'list', 'min:1', 'max:'.HostStatsStore::MAX_CORES],
            'cpu.cores.*' => ['required', 'numeric', 'between:0,100'],
            'memory' => ['required', 'array'],
            'memory.used_bytes' => ['required', 'integer', 'min:0'],
            'memory.total_bytes' => ['required', 'integer', 'min:0'],
            'disk' => ['required', 'array'],
            'disk.used_bytes' => ['required', 'integer', 'min:0'],
            'disk.total_bytes' => ['required', 'integer', 'min:0'],
            'temperature' => ['sometimes', 'nullable', 'array'],
            'temperature.cpu' => ['sometimes', 'nullable', 'numeric', 'between:-50,150'],
            'load' => ['required', 'array', 'list', 'size:3'],
            'load.*' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'uptime' => ['required', 'integer', 'min:0'],
        ];
    }

    /**
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                foreach (['memory', 'disk'] as $key) {
                    $used = $this->integer("$key.used_bytes");
                    $total = $this->integer("$key.total_bytes");
                    if ($used > $total * self::USED_TOLERANCE) {
                        $validator->errors()->add("$key.used_bytes", __('The used bytes may not exceed the total bytes.'));
                    }
                }
            },
        ];
    }

    public function node(): Node
    {
        return RemoteRequestNode::get($this);
    }
}

{{--
    Quota inputs shared by Admin → Settings → Quotas and the quota box on a user's page.
    $values   resource => int|null and nodes/eggs => int[]|null
    $optional true on a user's page: blank inputs and "use default" follow the default quota
    $defaults the default quota, shown as placeholders when $optional
    $nodes    all nodes;  $nests all nests with their eggs
--}}
@php
    $labels = [
        'servers' => [__('Servers'), __('How many servers in total.')],
        'cpu' => [__('CPU (%)'), __('Total CPU across all servers. 100% is one core.')],
        'memory' => [__('Memory (MiB)'), __('Total memory across all servers.')],
        'disk' => [__('Disk (MiB)'), __('Total disk space across all servers.')],
        'databases' => [__('Databases'), __('Total databases across all servers.')],
        'backups' => [__('Backups'), __('Total backups kept across all servers.')],
        'allocations' => [__('Extra ports'), __('Ports beyond the one each server gets automatically.')],
    ];
    $nodeIds = $values['nodes'] ?? null;
    $eggIds = $values['eggs'] ?? null;
@endphp
<div class="glass-quota-fields">
    @foreach($labels as $key => [$label, $help])
        <div class="form-group">
            <label class="control-label" for="quota-{{ $key }}">{{ $label }}</label>
            <input type="number" min="0" step="1" id="quota-{{ $key }}" name="{{ $key }}" class="form-control"
                   value="{{ old($key, $values[$key] ?? ($optional ? '' : 0)) }}"
                   @if($optional) placeholder="{{ __('Default: :value', ['value' => $defaults[$key]]) }}" @else required @endif>
            <p class="text-muted small">{{ $help }}</p>
        </div>
    @endforeach
</div>

<div class="row">
    <div class="form-group col-md-6">
        <label class="control-label">{{ __('Nodes') }}</label>
        @if($optional)
            <div class="glass-quota-mode">
                <label><input type="radio" name="nodes_mode" value="default" @if(is_null($nodeIds)) checked @endif> {{ __('Use default') }}</label>
                <label><input type="radio" name="nodes_mode" value="custom" @if(!is_null($nodeIds)) checked @endif> {{ __('Choose for this user') }}</label>
            </div>
        @endif
        <div class="glass-quota-list" @if($optional) data-quota-mode="nodes_mode" @endif>
            @forelse($nodes as $node)
                <label>
                    <input type="checkbox" name="nodes[]" value="{{ $node->id }}"
                           @if(in_array($node->id, $nodeIds ?? ($optional ? $defaults['nodes'] : []), true)) checked @endif>
                    {{ $node->name }} <span class="text-muted small">{{ $node->location->short ?? '' }}</span>
                </label>
            @empty
                <p class="text-muted small">{{ __('No nodes have been added yet.') }}</p>
            @endforelse
        </div>
        <p class="text-muted small">{{ __('Nodes users can create servers on. A free port on the node is picked automatically.') }}</p>
    </div>
    <div class="form-group col-md-6">
        <label class="control-label">{{ __('Server types (eggs)') }}</label>
        @if($optional)
            <div class="glass-quota-mode">
                <label><input type="radio" name="eggs_mode" value="default" @if(is_null($eggIds)) checked @endif> {{ __('Use default') }}</label>
                <label><input type="radio" name="eggs_mode" value="custom" @if(!is_null($eggIds)) checked @endif> {{ __('Choose for this user') }}</label>
            </div>
        @endif
        <div class="glass-quota-list" @if($optional) data-quota-mode="eggs_mode" @endif>
            @foreach($nests as $nest)
                @if($nest->eggs->isNotEmpty())
                    <div class="glass-quota-group">{{ $nest->name }}</div>
                    @foreach($nest->eggs as $egg)
                        <label>
                            <input type="checkbox" name="eggs[]" value="{{ $egg->id }}"
                                   @if(in_array($egg->id, $eggIds ?? ($optional ? $defaults['eggs'] : []), true)) checked @endif>
                            {{ $egg->name }}
                        </label>
                    @endforeach
                @endif
            @endforeach
        </div>
        <p class="text-muted small">{{ __('Server types users can pick. Their default variables are used; users can change them afterwards on the Startup page.') }}</p>
    </div>
</div>

@if($optional)
    <script>
        // A list that follows the default is shown greyed out and is not submitted.
        document.querySelectorAll('[data-quota-mode]').forEach(function (list) {
            var radios = document.querySelectorAll('input[name="' + list.dataset.quotaMode + '"]');
            var sync = function () {
                var custom = document.querySelector('input[name="' + list.dataset.quotaMode + '"]:checked').value === 'custom';
                list.classList.toggle('is-disabled', !custom);
                list.querySelectorAll('input').forEach(function (input) { input.disabled = !custom; });
            };
            radios.forEach(function (radio) { radio.addEventListener('change', sync); });
            sync();
        });
    </script>
@endif

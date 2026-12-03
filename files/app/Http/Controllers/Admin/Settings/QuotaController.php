<?php

namespace Pterodactyl\Http\Controllers\Admin\Settings;

use Illuminate\View\View;
use Pterodactyl\Models\Nest;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Http\RedirectResponse;
use Prologue\Alerts\AlertsMessageBag;
use Pterodactyl\Extensions\Themes\Quota;
use Pterodactyl\Http\Controllers\Controller;

/**
 * Admin → Settings → Quotas: turn self-service servers on or off and set the default
 * quota, and Admin → Users → (user) → Quota for one user's own quota.
 */
class QuotaController extends Controller
{
    public function __construct(private AlertsMessageBag $alert)
    {
    }

    public function index(): View
    {
        return view('admin.settings.quotas', [
            'enabled' => Quota::enabled(),
            'values' => Quota::defaults(),
            'nodes' => Node::query()->with('location')->orderBy('name')->get(),
            'nests' => Nest::query()->with(['eggs' => fn ($query) => $query->orderBy('name')])->orderBy('name')->get(),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate(array_merge([
            'enabled' => ['required', Rule::in(['0', '1'])],
        ], self::rules(false)));

        Quota::setEnabled($data['enabled'] === '1');
        Quota::setDefaults([
            ...array_map('intval', array_intersect_key($data, array_flip(Quota::RESOURCES))),
            'nodes' => $data['nodes'] ?? [],
            'eggs' => $data['eggs'] ?? [],
        ]);

        $this->alert->success(__('Quota settings have been updated.'))->flash();

        return redirect()->route('admin.settings.quotas');
    }

    public function updateUser(Request $request, User $user): RedirectResponse
    {
        $data = $request->validate(array_merge([
            'nodes_mode' => ['required', Rule::in(['default', 'custom'])],
            'eggs_mode' => ['required', Rule::in(['default', 'custom'])],
        ], self::rules(true)));

        $values = array_intersect_key($data, array_flip(Quota::RESOURCES));
        $values['nodes'] = $data['nodes_mode'] === 'custom' ? ($data['nodes'] ?? []) : null;
        $values['eggs'] = $data['eggs_mode'] === 'custom' ? ($data['eggs'] ?? []) : null;
        Quota::setOverrides($user, $values);

        $this->alert->success(__('The quota for this user has been updated.'))->flash();

        return redirect()->route('admin.users.view', $user->id);
    }

    /**
     * @param bool $optional per-user values may be left blank to follow the default
     */
    private static function rules(bool $optional): array
    {
        $rules = [];
        foreach (Quota::RESOURCES as $key) {
            $rules[$key] = [$optional ? 'nullable' : 'required', 'integer', 'min:0', 'max:' . Quota::MAXIMUM];
        }

        return array_merge($rules, [
            'nodes' => ['nullable', 'array'],
            'nodes.*' => ['integer', 'exists:nodes,id'],
            'eggs' => ['nullable', 'array'],
            'eggs.*' => ['integer', 'exists:eggs,id'],
        ]);
    }
}

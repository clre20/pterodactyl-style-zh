import type React from 'react';
import { __ } from '@/i18n';
import { useChangeFlash } from '@/lib/motion-state';
import { replaceable, useSkin } from '@/themes/skins';

/** The colour of a status pill: green, grey, yellow, red or blue. */
export type StatusPillTone = 'success' | 'neutral' | 'warning' | 'danger' | 'info';

/**
 * A common state with its own tone, label and dot: a server's power state (`running`, `offline`,
 * `starting`, `stopping`), what blocks it (`installing`, `transferring`, `suspended`, `maintenance`),
 * or a node's connection (`nodeOnline`, `nodeOffline`).
 */
export type StatusPillPreset =
    | 'running'
    | 'offline'
    | 'starting'
    | 'stopping'
    | 'installing'
    | 'transferring'
    | 'suspended'
    | 'maintenance'
    | 'nodeOnline'
    | 'nodeOffline';

export interface StatusPillProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'> {
    /** Fills in the tone, label and pulse of a common state; the props below override it. */
    status?: StatusPillPreset;
    /** Defaults to the preset's tone, or `neutral`. */
    tone?: StatusPillTone;
    /** The text after the dot, already translated. Defaults to the preset's label. */
    label?: string;
    /** A breathing ring around the dot, marking something live right now. */
    pulse?: boolean;
}

/** What a preset fills in. */
export interface StatusPillLook {
    tone: StatusPillTone;
    label: string;
    pulse: boolean;
}

/** The tone, label and pulse of a preset. */
export function statusPillPreset(status: StatusPillPreset): StatusPillLook {
    switch (status) {
        case 'running':
            return { tone: 'success', label: __('Running'), pulse: true };
        case 'offline':
            return { tone: 'danger', label: __('Offline'), pulse: false };
        case 'starting':
            return { tone: 'warning', label: __('Starting'), pulse: false };
        case 'stopping':
            return { tone: 'warning', label: __('Stopping'), pulse: false };
        case 'installing':
            return { tone: 'warning', label: __('Installing'), pulse: false };
        case 'transferring':
            return { tone: 'warning', label: __('Transferring'), pulse: false };
        case 'suspended':
            return { tone: 'danger', label: __('Suspended'), pulse: false };
        case 'maintenance':
            return { tone: 'warning', label: __('Maintenance'), pulse: false };
        case 'nodeOnline':
            return { tone: 'success', label: __('Online'), pulse: false };
        case 'nodeOffline':
            return { tone: 'danger', label: __('Offline', { context: 'node' }), pulse: false };
    }
}

/**
 * A rounded status pill: a coloured dot and a short label, such as "● Running".
 *
 * @example
 * <StatusPill status={server.status ?? 'offline'} />
 * <StatusPill status='nodeOnline' />
 * <StatusPill tone='neutral' label={__('Checking…')} />
 */
function CoreStatusPill({ status, tone, label, pulse, className, ...props }: StatusPillProps) {
    const preset = status ? statusPillPreset(status) : undefined;
    const resolvedTone = tone ?? preset?.tone ?? 'neutral';
    const text = label ?? preset?.label;
    const ui = useSkin('StatusPill', {
        tone: resolvedTone,
        pulse: pulse ?? preset?.pulse ?? false,
    });
    // A new state (not the first render) pops the pill and fades its label in; see assets/motion-state.css.
    const flash = useChangeFlash(`${status ?? ''}:${resolvedTone}:${text ?? ''}`);

    return (
        <span {...ui('root', className)} data-status={status} data-changed={flash.changed || undefined} {...props}>
            <span aria-hidden {...ui('dot')} />
            <span key={text} data-pill-label=''>
                {text}
            </span>
        </span>
    );
}

const StatusPill = replaceable('StatusPill', CoreStatusPill);

export default StatusPill;

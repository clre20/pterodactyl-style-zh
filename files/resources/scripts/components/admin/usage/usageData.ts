import type {
    UsagePurgeGranularity,
    UsagePurgeInput,
    UsagePurgePeriod,
    UsagePurgeResult,
    UsageSubjectFilter,
} from '@/api/admin/usage/queries';
import type { SubjectMode } from '@/components/admin/usage/UsageSubjectPicker';
import { __ } from '@/i18n';

/** The delete form as the admin fills it in; dates are Y-m-d. */
export interface PurgeForm {
    mode: SubjectMode;
    node?: number;
    server?: number;
    includeServers: boolean;
    period: UsagePurgePeriod;
    before: string;
    from: string;
    to: string;
    granularity: UsagePurgeGranularity;
}

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export const isDay = (value: string): boolean => DAY.test(value);

/** The picker mode of a page filter: the delete form starts at the node or server the page shows. */
export function modeOfFilter({ node, server }: UsageSubjectFilter): SubjectMode {
    if (node) {
        return 'node';
    }

    return server ? 'server' : 'all';
}

/** The subject picker's value for the form: only the chosen mode's node or server. */
export function filterOfForm({ mode, node, server }: PurgeForm): UsageSubjectFilter {
    if (mode === 'node') {
        return { node };
    }

    return mode === 'server' ? { server } : {};
}

/**
 * The request for a filled-in form, or null while something is missing: a node or server
 * mode without its node or server never turns into "everything".
 */
export function purgeInput(form: PurgeForm): UsagePurgeInput | null {
    const input: UsagePurgeInput = { scope: 'all', period: form.period, granularity: form.granularity };

    if (form.mode === 'node') {
        if (!form.node) {
            return null;
        }

        input.scope = 'node';
        input.id = form.node;
        input.include_servers = form.includeServers;
    } else if (form.mode === 'server') {
        if (!form.server) {
            return null;
        }

        input.scope = 'server';
        input.id = form.server;
    }

    if (form.period === 'before') {
        if (!isDay(form.before)) {
            return null;
        }

        input.before = form.before;
    } else if (form.period === 'range') {
        if (!isDay(form.from) || !isDay(form.to) || form.from > form.to) {
            return null;
        }

        input.from = form.from;
        input.to = form.to;
    }

    return input;
}

/** Hourly detail and daily summary rows of a preview or deletion. */
export const purgeBreakdown = ({ rows }: UsagePurgeResult) => ({
    hourly: rows.server_hourly + rows.node_hourly,
    daily: rows.server_daily + rows.node_daily,
});

/** A retention period as people say it: 30 days, 6 months, 2 years. */
export function retentionLabel(days: number): string {
    if (days >= 365 && days % 365 === 0) {
        return days === 365 ? __('1 year') : __('{{count}} years', { count: days / 365 });
    }

    if (days >= 180 && days < 365 && days % 30 === 0) {
        return __('{{count}} months', { count: days / 30 });
    }

    return days === 1 ? __('1 day') : __('{{count}} days', { count: days });
}

/** The offered periods, plus a stored one that is not among them (from the environment). */
export const retentionOptions = (presets: readonly number[], current: number): number[] =>
    presets.includes(current) ? [...presets] : [...presets, current].sort((a, b) => a - b);

/** A whole number of days within the limits, or null. */
export function parseDays(value: string, min: number, max: number): number | null {
    if (!/^\d+$/.test(value.trim())) {
        return null;
    }

    const days = Number(value);

    return days >= min && days <= max ? days : null;
}

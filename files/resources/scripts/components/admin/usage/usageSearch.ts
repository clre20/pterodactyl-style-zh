import type { UsageRangeInput, UsageSubjectFilter } from '@/api/admin/usage/queries';
import { isFiniteNumber, isString } from '@/lib/objects';

/**
 * The usage page's URL state, so a view can be bookmarked: `?range=month&node=3`,
 * `?range=custom&from=2026-12-01&to=2026-12-10&server=12`. Today and every server are the defaults.
 */
export interface UsageSearch {
    range?: 'month' | 'year' | 'custom';
    from?: string;
    to?: string;
    node?: number;
    server?: number;
}

/** A search value as the router hands it over (JSON-parsed when it could be), or as the raw query string has it. */
type UsageSearchValue = string | number | boolean | null | undefined;

export interface RawUsageSearch {
    range?: UsageSearchValue;
    from?: UsageSearchValue;
    to?: UsageSearchValue;
    node?: UsageSearchValue;
    server?: UsageSearchValue;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day as Y-m-d, or undefined. */
const parseDate = (value: UsageSearchValue): string | undefined => {
    if (!isString(value) || !DATE.test(value)) {
        return undefined;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : undefined;
};

const MAX_ID = 4_294_967_295;

/** A positive id below the panel's unsigned integer limit, or undefined. */
export const parseUsageId = (value: UsageSearchValue): number | undefined => {
    let id = Number.NaN;

    if (isFiniteNumber(value)) {
        id = value;
    } else if (isString(value) && /^\d{1,10}$/.test(value)) {
        id = Number(value);
    }

    return Number.isSafeInteger(id) && id >= 1 && id <= MAX_ID ? id : undefined;
};

export const parseUsageSearch = (search: RawUsageSearch): UsageSearch => {
    const result: UsageSearch = {};
    const from = parseDate(search.from);
    const to = parseDate(search.to);

    if (search.range === 'month' || search.range === 'year') {
        result.range = search.range;
    } else if (search.range === 'custom' && from && to && from <= to) {
        Object.assign(result, { range: 'custom', from, to });
    }

    // A node and a server cannot be combined; the node wins.
    const node = parseUsageId(search.node);
    const server = parseUsageId(search.server);

    if (node) {
        result.node = node;
    } else if (server) {
        result.server = server;
    }

    return result;
};

/** Whether the URL asked for a node or server that the parsed search had to drop. */
export const hasRejectedSubject = (raw: RawUsageSearch, parsed: UsageSearch): boolean =>
    (raw.node !== undefined && parsed.node === undefined) || (raw.server !== undefined && parsed.server === undefined);

export const usageRangeOf = ({ range, from, to }: UsageSearch): UsageRangeInput =>
    range === 'custom' ? { range, from, to } : { range: range ?? 'today' };

export const usageFilterOf = ({ node, server }: UsageSearch): UsageSubjectFilter => {
    if (node) {
        return { node };
    }

    return server ? { server } : {};
};

/** The search for a range and subject, leaving the defaults out of the URL. */
export const toUsageSearch = (range: UsageRangeInput, filter: UsageSubjectFilter): UsageSearch => {
    const search: UsageSearch = {};

    if (range.range === 'custom' && range.from && range.to) {
        Object.assign(search, { range: 'custom', from: range.from, to: range.to });
    } else if (range.range === 'month' || range.range === 'year') {
        search.range = range.range;
    }

    return { ...search, ...usageFilterOf(filter) };
};

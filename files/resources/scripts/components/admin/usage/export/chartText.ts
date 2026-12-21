/**
 * Text for the chart image. Widths are estimated per character rather than measured by the browser
 * (CJK glyphs are a full em), which keeps the layout deterministic and testable, and errs wide so
 * text never collides whichever local font ends up drawing it.
 */

/** Characters XML 1.0 does not allow at all (control characters other than tab and newlines). */
// oxlint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

const ENTITIES: ReadonlyMap<string, string> = new Map([
    ['&', '&amp;'],
    ['<', '&lt;'],
    ['>', '&gt;'],
    ['"', '&quot;'],
    ["'", '&#39;'],
]);

/** Escapes text and attribute values; CJK and emoji pass through untouched. */
export const escapeXml = (value: string): string =>
    value.replaceAll(INVALID_XML, '').replaceAll(/[&<>"']/g, (char) => ENTITIES.get(char) ?? char);

const WIDE_RANGES: readonly (readonly [number, number])[] = [
    [0x1100, 0x115f],
    [0x2e80, 0xa4cf],
    [0xac00, 0xd7a3],
    [0xf900, 0xfaff],
    [0xfe30, 0xfe4f],
    [0xff00, 0xff60],
    [0xffe0, 0xffe6],
    [0x1f300, 0x10ffff],
];

const isWide = (code: number): boolean => WIDE_RANGES.some(([from, to]) => code >= from && code <= to);

/** The width of one character in em. */
const charWidth = (char: string): number => {
    if (isWide(char.codePointAt(0) ?? 0)) {
        return 1;
    }

    if (char === ' ') {
        return 0.28;
    }

    if (/[a-z]/.test(char)) {
        return /[fijlrt]/.test(char) ? 0.34 : 0.56;
    }

    if (/[A-Z]/.test(char)) {
        return 0.68;
    }

    return /[.,:;'|!·]/.test(char) ? 0.3 : 0.6;
};

/** An estimate of a string's rendered width in px. */
export const textWidth = (text: string, size: number, weight = 400): number => {
    let em = 0;

    for (const char of text) {
        em += charWidth(char);
    }

    return em * size * (weight >= 600 ? 1.06 : 1);
};

/** Cuts a string to fit a width, ending it with an ellipsis. */
export const fitText = (text: string, size: number, maxWidth: number, weight = 400): string => {
    if (textWidth(text, size, weight) <= maxWidth) {
        return text;
    }

    const chars = [...text];

    while (chars.length > 0 && textWidth(`${chars.join('')}…`, size, weight) > maxWidth) {
        chars.pop();
    }

    return chars.length > 0 ? `${chars.join('').trimEnd()}…` : '';
};

/** A filesystem-safe ASCII slug; names that are all CJK fall back to `fallback`. */
export const slug = (value: string, fallback: string): string => {
    const out = value
        .normalize('NFKD')
        .replaceAll(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/g, '-')
        .replaceAll(/^-+|-+$/g, '')
        .slice(0, 40)
        .replaceAll(/-+$/g, '');

    return out || fallback;
};

export type ChartFileSubject = { kind: 'all' } | { kind: 'node' | 'server'; id: number };

/** `usage-cpu-node-3-2026-12-01_2026-12-21.png`. */
export const chartFilename = (file: {
    metric: string;
    subject: ChartFileSubject;
    from: string;
    to: string;
    extension: 'png' | 'svg';
}): string => {
    const who = file.subject.kind === 'all' ? 'all' : `${file.subject.kind}-${file.subject.id}`;
    const day = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : slug(value, 'range'));

    return `usage-${slug(file.metric, 'chart')}-${who}-${day(file.from)}_${day(file.to)}.${file.extension}`;
};

/** Scales, ticks and line paths of the chart image. */

export type Reading = number | null | undefined;

export const isReading = (value: Reading): value is number =>
    value !== null && value !== undefined && Number.isFinite(value);

/** The extent of every finite value, or null when there is none. */
export const valueExtent = (series: readonly { values: readonly Reading[] }[]): [number, number] | null => {
    let min = Infinity;
    let max = -Infinity;

    for (const { values } of series) {
        for (const value of values) {
            if (isReading(value)) {
                min = Math.min(min, value);
                max = Math.max(max, value);
            }
        }
    }

    return min === Infinity ? null : [min, max];
};

/** The index of the largest value, or -1. */
export const argMax = (values: readonly Reading[]): number => {
    let best = -1;
    let bestValue = -Infinity;

    for (const [index, value] of values.entries()) {
        if (isReading(value) && value > bestValue) {
            best = index;
            bestValue = value;
        }
    }

    return best;
};

/** A "nice" step (1, 2, 2.5 or 5 times a power of ten) that splits `span` into about `count` parts. */
export const niceStep = (span: number, count: number): number => {
    if (!(span > 0) || count < 1) {
        return 1;
    }

    const raw = span / count;
    const power = 10 ** Math.floor(Math.log10(raw));
    const fraction = raw / power;
    const nice = [1, 2, 2.5, 5].find((step) => fraction <= step) ?? 10;

    return nice * power;
};

export interface LinearScale {
    min: number;
    max: number;
    ticks: number[];
}

export type ChartAxisKind = 'number' | 'bytes';

export interface ScaleOptions {
    count?: number;
    /** Whether the axis starts at zero (false lets a temperature axis start near its lowest reading). */
    zero?: boolean;
    /** `bytes` steps in a power of 1024 so ticks read "256 MiB", "512 MiB" rather than "268.4 MB". */
    axis?: ChartAxisKind;
}

/** The bounds to scale: zero included when asked, and a flat line (or nothing) widened to a usable span. */
const scaleBounds = (extent: [number, number] | null, zero: boolean): [number, number] => {
    let [low, high] = extent ?? [0, 0];

    if (zero) {
        low = Math.min(0, low);
        high = Math.max(0, high);
    }

    if (high > low) {
        return [low, high];
    }

    if (low === 0) {
        return [0, 1];
    }

    const half = Math.abs(low) * 0.5;

    return zero ? [low, low + half] : [low - half, low + half];
};

/** The y domain and ticks for an extent: about `count` intervals of a nice step, with headroom. */
export const niceScale = (extent: [number, number] | null, options: ScaleOptions = {}): LinearScale => {
    const { count = 4, zero = true, axis = 'number' } = options;
    const [low, high] = scaleBounds(extent, zero);
    let unit = 1;

    while (axis === 'bytes' && high / unit >= 1024) {
        unit *= 1024;
    }

    const step = niceStep((high - low) / unit, count) * unit;
    const min = zero && low >= 0 ? 0 : Math.floor(low / step) * step;
    let max = Math.ceil(high / step) * step;

    // A peak never sits on the top edge.
    if (extent && max - high < step * 0.08) {
        max += step;
    }

    const ticks: number[] = [];

    for (let value = min; value <= max + step / 1e6; value += step) {
        ticks.push(Number(value.toPrecision(12)));
    }

    return { min, max: ticks.at(-1) ?? max, ticks };
};

/* Time axis --------------------------------------------------------------------------------------- */

export interface PeriodParts {
    year: number;
    month: number;
    day: number;
    hour: number;
}

/** The wall-clock fields of a period as the panel wrote it (already in its timezone). */
export const periodParts = (period: string): PeriodParts | null => {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}))?/.exec(period);

    if (!match) {
        return null;
    }

    return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]), hour: Number(match[4] ?? 0) };
};

export const pad2 = (value: number): string => String(value).padStart(2, '0');

export interface TimeTick {
    index: number;
    label: string;
}

const monthName = (locale: string, year: number, month: number): string => {
    try {
        return new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(
            new Date(Date.UTC(year, month - 1, 1))
        );
    } catch {
        return String(month);
    }
};

const dayLabel = (part: PeriodParts): string => `${pad2(part.month)}/${pad2(part.day)}`;

type TickTest = (part: PeriodParts, index: number) => boolean;

const pick = (parts: readonly (PeriodParts | null)[], test: TickTest, label: (part: PeriodParts) => string) =>
    parts.flatMap((part, index) => (part && test(part, index) ? [{ index, label: label(part) }] : []));

/** Every few hours, or every few days at midnight on a multi-day hourly range. */
const hourTicks = (parts: readonly (PeriodParts | null)[], max: number): TimeTick[] => {
    const count = parts.length;
    const days = count / 24;
    const step = [1, 2, 3, 4, 6, 12].find((hours) => count / hours <= max);

    if (step) {
        return pick(
            parts,
            (part) => part.hour % step === 0,
            (part) => (part.hour === 0 && days > 1 ? dayLabel(part) : `${pad2(part.hour)}:00`)
        );
    }

    const dayStep = Math.max(1, Math.ceil(days / max));

    return pick(parts, (part, index) => part.hour === 0 && Math.floor(index / 24) % dayStep === 0, dayLabel);
};

/** Every few days; weekly ticks land on fixed days of the month (1, 8, 15, 22). */
const dayTicks = (parts: readonly (PeriodParts | null)[], max: number): TimeTick[] => {
    const step = [1, 2, 3, 5, 7, 14].find((days) => parts.length / days <= max) ?? 14;
    const test: TickTest =
        step >= 7 ? (part) => part.day % step === 1 && part.day < 29 : (_part, index) => index % step === 0;

    return pick(parts, test, dayLabel);
};

/** Month starts, every few months on long ranges; January shows the year. */
const monthTicks = (parts: readonly (PeriodParts | null)[], max: number, locale: string): TimeTick[] => {
    const months = Math.max(1, parts.filter((part) => part?.day === 1).length);
    const step = [1, 2, 3, 4, 6, 12].find((size) => months / size <= max) ?? 12;
    const ticks = pick(
        parts,
        (part) => part.day === 1 && (part.month - 1) % step === 0,
        (part) => (part.month === 1 ? String(part.year) : monthName(locale, part.year, part.month))
    );

    return ticks.length > 0
        ? ticks
        : pick(
              parts,
              (_part, index) => index === 0,
              (part) => monthName(locale, part.year, part.month)
          );
};

/** Ticks on round boundaries: every few hours, days, weeks or months, at most `max` of them. */
export const timeTicks = (
    periods: readonly string[],
    granularity: 'hour' | 'day',
    locale: string,
    max = 8
): TimeTick[] => {
    const parts = periods.map(periodParts);

    if (parts.length === 0) {
        return [];
    }

    if (granularity === 'hour') {
        return hourTicks(parts, max);
    }

    return parts.length <= 62 ? dayTicks(parts, max) : monthTicks(parts, max, locale);
};

/* Paths ------------------------------------------------------------------------------------------- */

export type Point = [number, number];

export const round = (value: number): string => String(Math.round(value * 10) / 10);

/** The runs of consecutive points between gaps. */
export const segments = (
    values: readonly Reading[],
    x: (index: number) => number,
    y: (value: number) => number
): Point[][] => {
    const out: Point[][] = [];
    let run: Point[] = [];

    for (const [index, value] of values.entries()) {
        if (isReading(value)) {
            run.push([x(index), y(value)]);
        } else if (run.length > 0) {
            out.push(run);
            run = [];
        }
    }

    if (run.length > 0) {
        out.push(run);
    }

    return out;
};

const linePath = (points: readonly Point[]): string =>
    points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${round(x)},${round(y)}`).join('');

/** Fritsch–Carlson tangents: zero at a local extreme, so the curve never overshoots. */
const monotoneTangents = (points: readonly Point[]): number[] => {
    const slopes: number[] = [];

    for (let i = 0; i < points.length - 1; i++) {
        const [xa, ya] = points[i]!;
        const [xb, yb] = points[i + 1]!;

        slopes.push((yb - ya) / (xb - xa || 1));
    }

    const tangents = [slopes[0]!];

    for (let i = 1; i < slopes.length; i++) {
        const a = slopes[i - 1]!;
        const b = slopes[i]!;

        tangents.push(a * b <= 0 ? 0 : (3 * a * b) / (Math.max(a, b) * 2 + Math.min(a, b)));
    }

    tangents.push(slopes.at(-1)!);

    return tangents;
};

/**
 * A monotone cubic curve through points (as d3's curveMonotoneX): smooth, but never overshooting a
 * peak or dipping below zero between two readings. Dense series are drawn straight.
 */
export const monotonePath = (points: readonly Point[]): string => {
    if (points.length <= 2 || points.length > 400) {
        return linePath(points);
    }

    const tangents = monotoneTangents(points);
    let d = linePath(points.slice(0, 1));

    for (let i = 0; i < points.length - 1; i++) {
        const [xa, ya] = points[i]!;
        const [xb, yb] = points[i + 1]!;
        const third = (xb - xa) / 3;
        const c1 = `${round(xa + third)},${round(ya + tangents[i]! * third)}`;
        const c2 = `${round(xb - third)},${round(yb - tangents[i + 1]! * third)}`;

        d += `C${c1},${c2},${round(xb)},${round(yb)}`;
    }

    return d;
};

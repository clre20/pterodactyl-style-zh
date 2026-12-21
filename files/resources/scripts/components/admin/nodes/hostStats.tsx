import { Thermometer } from 'lucide-react';
import type { AdminHostStats } from '@/api/admin/overview/queries';
import { ringGaugeLevel, type RingGaugeLevel } from '@/sdk';
import { __ } from '@/i18n';

/** A reading older than this means the agent stopped reporting (it pushes every 10 seconds). */
export const HOST_STALE_MS = 60_000;

export type TemperatureLevel = 'normal' | 'warning' | 'danger';

/** Below 60 °C is normal, 60 to 80 °C a warning, above 80 °C danger. */
export const temperatureLevel = (celsius: number): TemperatureLevel => {
    if (celsius > 80) {
        return 'danger';
    }

    return celsius >= 60 ? 'warning' : 'normal';
};

export const formatTemperature = (celsius: number): string => `${Number(celsius.toFixed(1))}°C`;

export const formatHostPercent = (value: number): string => `${Number(value.toFixed(1))}%`;

/** Uptime in seconds as "3d 4h 12m". */
export const formatUptime = (seconds: number): string => {
    const total = Math.max(0, Math.floor(seconds));

    return __('{{days}}d {{hours}}h {{minutes}}m', {
        days: Math.floor(total / 86_400),
        hours: Math.floor((total % 86_400) / 3_600),
        minutes: Math.floor((total % 3_600) / 60),
    });
};

const parseVersion = (value: string | null | undefined): number[] | null => {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]*)?$/.exec((value ?? '').trim());

    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
};

/** Whether a node's Wings is behind the latest release; false unless both look like x.y.z versions. */
export const isOutdatedVersion = (current: string | null | undefined, latest: string | null | undefined): boolean => {
    const have = parseVersion(current);
    const want = parseVersion(latest);

    if (!have || !want) {
        return false;
    }

    for (let index = 0; index < 3; index++) {
        if (have[index] !== want[index]) {
            return have[index] < want[index];
        }
    }

    return false;
};

/** Whether the reading is older than the agent's reporting allows; an unparsable time counts as fresh. */
export const isHostStale = (host: Pick<AdminHostStats, 'received_at'>, now = Date.now()): boolean => {
    const received = Date.parse(host.received_at);

    return Number.isFinite(received) && now - received > HOST_STALE_MS;
};

export const percentOfBytes = (used: number, total: number): number | null =>
    total > 0 ? Math.min(100, Math.max(0, (used / total) * 100)) : null;

const temperatureClass = {
    normal: 'border-border bg-muted/60 text-foreground',
    warning: 'border-warning/30 bg-warning/10 text-warning',
    danger: 'border-destructive/30 bg-destructive/10 text-destructive',
} satisfies Record<TemperatureLevel, string>;

/** The host's CPU temperature as a small chip, coloured by how hot it runs; "—" without a sensor. */
export function TemperatureChip({ celsius, className = '' }: { celsius: number | null; className?: string }) {
    const level = celsius === null ? 'normal' : temperatureLevel(celsius);
    const text = celsius === null ? __('No sensor') : formatTemperature(celsius);

    return (
        <span
            data-part='temperature'
            data-level={level}
            title={__('CPU temperature: {{value}}', { value: text })}
            aria-label={__('CPU temperature: {{value}}', { value: text })}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums transition-[color,background-color,border-color] duration-(--motion-base) ease-(--ease-out) ${temperatureClass[level]} ${className}`}
        >
            <Thermometer aria-hidden className='size-3.5' />
            {text}
        </span>
    );
}

const barTone = {
    normal: 'bg-primary',
    warning: 'bg-warning',
    danger: 'bg-destructive',
} satisfies Record<RingGaugeLevel, string>;

/** A bar's fill colour: amber from 80%, red from 90%, as on the ring gauges. */
export const coreBarClass = (percent: number): string => barTone[ringGaugeLevel(percent)];

const clampPercent = (value: number): number => Math.min(100, Math.max(0, value));

/** One line summing up the cores for assistive technology. */
export const coresSummary = (cores: readonly number[]): string =>
    __('{{count}} cores, busiest at {{max}}', {
        count: cores.length,
        max: formatHostPercent(cores.length > 0 ? Math.max(...cores) : 0),
    });

/** Bars per row of the strip; more cores wrap into thinner rows that share the same height. */
const STRIP_ROW = 64;
const STRIP_HEIGHT = 20;

/**
 * Every core as a thin vertical bar, in a strip at most 20 pixels tall. Any core count fits: past
 * 64 cores the bars wrap into more, shorter rows. Read as one image with a summary.
 */
export function CoreStrip({ cores, className = '' }: { cores: readonly number[]; className?: string }) {
    const rows: number[][] = [];

    for (let start = 0; start < cores.length; start += STRIP_ROW) {
        rows.push(cores.slice(start, start + STRIP_ROW));
    }

    const rowHeight = Math.max(3, Math.floor((STRIP_HEIGHT - (rows.length - 1)) / Math.max(rows.length, 1)));

    return (
        <div
            data-part='core-strip'
            role='img'
            aria-label={coresSummary(cores)}
            title={coresSummary(cores)}
            className={`flex min-w-0 flex-col gap-px ${className}`}
        >
            {rows.map((row, rowIndex) => (
                <div
                    key={rowIndex}
                    className={`flex min-w-0 items-end ${row.length > 16 ? 'gap-px' : 'gap-0.5'}`}
                    style={{ height: rowHeight }}
                >
                    {row.map((value, index) => (
                        <span
                            key={index}
                            className='relative h-full min-w-0 flex-1 overflow-hidden rounded-xs bg-muted'
                        >
                            <span
                                className={`absolute inset-x-0 bottom-0 transition-[height,background-color] duration-(--motion-base) ease-(--ease-out) ${coreBarClass(value)}`}
                                style={{ height: `${Math.max(clampPercent(value), 4)}%` }}
                            />
                        </span>
                    ))}
                </div>
            ))}
        </div>
    );
}

/** A horizontal meter, such as one core's or the memory's use. */
export function MeterBar({ percent, className = '' }: { percent: number | null; className?: string }) {
    return (
        <span aria-hidden className={`relative block h-1.5 overflow-hidden rounded-full bg-muted ${className}`}>
            {percent !== null && (
                <span
                    className={`absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-(--motion-base) ease-(--ease-out) ${coreBarClass(percent)}`}
                    style={{ width: `${clampPercent(percent)}%` }}
                />
            )}
        </span>
    );
}

import { useState, type ComponentProps, type MouseEvent } from 'react';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { bytesToString } from '@/lib/formatters';
import Sparkline from './Sparkline';
import {
    readTrendMetric,
    saveTrendMetric,
    TREND_METRICS,
    type LiveReading,
    type LiveServer,
    type TrendMetric,
} from './liveStats';

const labels = {
    cpu: __('CPU'),
    memory: __('Memory'),
    network: __('Network'),
} satisfies Record<TrendMetric, string>;

const rate = (bytes: number) => `${bytesToString(bytes)}/s`;

const readingText = (metric: TrendMetric, reading: LiveReading | undefined): string => {
    if (!reading) {
        return '—';
    }

    switch (metric) {
        case 'cpu':
            return `${reading.cpu.toFixed(1)} %`;
        case 'memory':
            return bytesToString(reading.memory);
        case 'network':
            return `↓ ${rate(reading.rxRate)} ↑ ${rate(reading.txRate)}`;
    }
};

type Lines = ComponentProps<typeof Sparkline>['lines'];

const trendLines = (metric: TrendMetric, history: LiveServer['history'] | undefined): Lines => {
    switch (metric) {
        case 'cpu':
            return [{ values: history?.cpu ?? [], className: 'text-primary' }];
        case 'memory':
            return [{ values: history?.memory ?? [], className: 'text-chart-3' }];
        case 'network':
            return [
                { values: history?.network ?? [], className: 'text-chart-2' },
                { values: history?.upload ?? [], className: 'text-chart-4' },
            ];
    }
};

/** Buttons sit inside the row's link, so a press must not open the server. */
const stop = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
};

interface Props {
    readonly uuid: string;
    /** The server's live readings from the list's model; null until the first one arrives. */
    readonly live: LiveServer | null;
    /** Percent of one core; 0 when unlimited. */
    readonly cpuLimit: number;
    /** Bytes; 0 when unlimited. */
    readonly memoryLimit: number;
    readonly className?: string;
}

/** A server's live trend line, switchable between CPU, memory and network (download and upload). */
export default function ServerTrend({ uuid, live, cpuLimit, memoryLimit, className }: Props) {
    const [metric, setMetric] = useState<TrendMetric>(() => readTrendMetric(uuid));

    const choose = (event: MouseEvent, next: TrendMetric) => {
        stop(event);
        setMetric(next);
        saveTrendMetric(uuid, next);
    };

    const value = readingText(metric, live?.reading);
    // Unlimited servers scale CPU to one core and memory to the largest reading.
    const limits = { cpu: cpuLimit || 100, memory: memoryLimit || undefined, network: undefined };

    return (
        <div className={cn('flex min-w-0 flex-col gap-1', className)}>
            <div className='flex items-center justify-between gap-2 text-xs'>
                <div role='group' aria-label={__('Trend line')} className='flex gap-0.5 rounded-sm bg-muted p-0.5'>
                    {TREND_METRICS.map((option) => (
                        <button
                            key={option}
                            type='button'
                            aria-pressed={metric === option}
                            onClick={(event) => choose(event, option)}
                            className={cn(
                                'rounded-sm px-1.5 py-0.5 transition-colors',
                                metric === option
                                    ? 'bg-card text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            {labels[option]}
                        </button>
                    ))}
                </div>
                <span className='truncate font-mono text-muted-foreground tabular-nums'>{value}</span>
            </div>
            <Sparkline
                label={__('{{metric}} trend', { metric: labels[metric] })}
                max={limits[metric]}
                lines={trendLines(metric, live?.history)}
            />
        </div>
    );
}

export { stop as stopRowNavigation };

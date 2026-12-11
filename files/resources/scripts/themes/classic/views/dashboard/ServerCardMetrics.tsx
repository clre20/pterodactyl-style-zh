import { bytesToString, cn, CountUp, Spinner, __ } from '@/sdk';
import type { ServerCardState, ServerStatMetric, ViewProps } from '@/sdk/theme';

interface Column {
    readonly label: string;
    readonly value: string;
    readonly limit: string;
    /** The value's colour: amber past 80% of the limit, red past 90%, faint when there is no usage. */
    readonly ink: string;
    /** `danger` past 90%: the value pulses once as it crosses (assets/motion-state.css). */
    readonly alarm?: ServerStatMetric['alarm'];
}

const inks = { danger: 'text-destructive', warning: 'text-warning' } as const;
/** The alarm in words, since the colour alone doesn't reach a screen reader. */
const alarms = { danger: __('(critical)'), warning: __('(high)') } as const;
const ink = ({ alarm }: ServerStatMetric): string => (alarm ? inks[alarm] : 'text-foreground');
const percent = (value: number) => `${value.toFixed(1)}%`;
const limitOf = (limit: number, format: (value: number) => string) => (limit === 0 ? __('Unlimited') : format(limit));

function columns(state: ServerCardState): Column[] {
    if (state.kind !== 'ready') {
        // A server without usage keeps the columns, so the rows stay aligned.
        return [__('CPU'), __('Memory'), __('Disk')].map((label) => ({
            label,
            value: '—',
            limit: '',
            ink: 'text-muted-foreground',
        }));
    }

    return [
        {
            label: __('CPU'),
            value: percent(state.cpu.value),
            limit: limitOf(state.cpu.limit, (limit) => `${limit}%`),
            ink: ink(state.cpu),
            alarm: state.cpu.alarm,
        },
        {
            label: __('Memory'),
            value: bytesToString(state.memory.value),
            limit: limitOf(state.memory.limit, bytesToString),
            ink: ink(state.memory),
            alarm: state.memory.alarm,
        },
        {
            label: __('Disk'),
            value: bytesToString(state.disk.value),
            limit: limitOf(state.disk.limit, bytesToString),
            ink: ink(state.disk),
            alarm: state.disk.alarm,
        },
    ];
}

export default function ServerCardMetrics({ model, className }: ViewProps<'dashboard.serverCard.metrics'>) {
    const { state } = model;

    return (
        <div className={cn('grid grid-cols-3 gap-3 @3xl:w-80 @3xl:shrink-0', className)}>
            {state.kind === 'loading' ? (
                <div className='col-span-3 flex h-12 items-center justify-center'>
                    <Spinner size='small' />
                </div>
            ) : (
                columns(state).map(({ label, value, limit, ink: valueInk, alarm }) => (
                    <div key={label} className='min-w-0'>
                        <p className='text-xs text-muted-foreground'>{label}</p>
                        <p
                            data-alarm={alarm ?? 'normal'}
                            className={cn(
                                'truncate text-sm leading-6 font-semibold tabular-nums @xl:text-base',
                                valueInk
                            )}
                        >
                            <CountUp value={value} />
                            {alarm && <span className='sr-only'>{alarms[alarm]}</span>}
                        </p>
                        <p className='truncate text-xs text-muted-foreground/80 tabular-nums'>
                            {limit && `/ ${limit}`}
                        </p>
                    </div>
                ))
            )}
        </div>
    );
}

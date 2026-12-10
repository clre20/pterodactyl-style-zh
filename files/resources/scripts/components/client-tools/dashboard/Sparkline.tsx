import { cn } from '@/lib/cn';
import { HISTORY_POINTS } from './liveStats';

interface Line {
    readonly values: readonly number[];
    readonly className: string;
}

interface Props {
    readonly lines: readonly Line[];
    /** The value the top of the chart stands for; the largest value drawn when unset. */
    readonly max?: number;
    readonly className?: string;
    readonly label: string;
}

const WIDTH = 120;
const HEIGHT = 32;

/**
 * The readings spread over the full width until the history fills up, so the first few already draw
 * a visible line rather than a sliver at the right edge.
 */
function points(values: readonly number[], max: number): string {
    const step = WIDTH / (Math.min(Math.max(values.length, 2), HISTORY_POINTS) - 1);

    return values
        .map((value, index) => {
            const x = index * step;
            const y = HEIGHT - 2 - (Math.min(value, max) / max) * (HEIGHT - 4);

            return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
}

/** A small trend line, newest reading on the right. */
export default function Sparkline({ lines, max, className, label }: Props) {
    const top = Math.max(max ?? 0, ...lines.flatMap((line) => line.values), 1e-6);

    return (
        <svg
            role='img'
            aria-label={label}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio='none'
            className={cn('h-8 w-full overflow-visible', className)}
        >
            <line x1={0} x2={WIDTH} y1={HEIGHT - 1} y2={HEIGHT - 1} className='stroke-border' strokeWidth={1} />
            {lines.map((line) =>
                line.values.length > 0 ? (
                    <polyline
                        key={line.className}
                        // A single reading is drawn as a level line until the next one arrives.
                        points={points(line.values.length === 1 ? [...line.values, ...line.values] : line.values, top)}
                        fill='none'
                        stroke='currentColor'
                        strokeWidth={1.75}
                        strokeLinejoin='round'
                        strokeLinecap='round'
                        vectorEffect='non-scaling-stroke'
                        className={line.className}
                    />
                ) : null
            )}
        </svg>
    );
}

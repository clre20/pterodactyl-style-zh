import { replaceable, useSkin } from '@/themes/skins';

/** The ring's colour below the warning threshold: CPU is `primary`, memory `accent` and disk `cyan` by convention. */
export type RingGaugeColor = 'primary' | 'accent' | 'cyan' | 'success' | 'neutral';
/** `warning` from `warningAt`, `danger` from `dangerAt`; either replaces the ring's colour. */
export type RingGaugeLevel = 'normal' | 'warning' | 'danger';

export interface RingGaugeProps {
    /** Percent used; above 100 fills the ring and shows `danger`. `null` draws the empty track and "—". */
    percent: number | null;
    /** The text in the centre, such as "1.2 GiB". Defaults to the rounded percent. */
    value?: string;
    /** A small caption below the value inside the ring, such as "CPU". */
    caption?: string;
    color?: RingGaugeColor;
    /** Width and height in pixels; a class on `className` can override them, such as for small screens. */
    size?: number;
    /** Width of the ring, in a 120-unit box. */
    stroke?: number;
    /** Percent from which the ring turns amber. */
    warningAt?: number;
    /** Percent from which the ring turns red. */
    dangerAt?: number;
    /** Names the gauge for assistive technology; defaults to the caption and value. */
    label?: string;
    className?: string;
}

const BOX = 120;
const CENTRE = BOX / 2;

/** The level of a reading against the thresholds. */
export function ringGaugeLevel(percent: number | null, warningAt = 80, dangerAt = 90): RingGaugeLevel {
    if (percent === null) {
        return 'normal';
    }

    if (percent >= dangerAt) {
        return 'danger';
    }

    return percent >= warningAt ? 'warning' : 'normal';
}

/** Where the value sits in the 120-unit box and how large it is. */
interface ValueLayout {
    y: number;
    fontSize: number;
}

/** A long value is smaller, and the value rises above a caption. */
function valueLayout(text: string, captioned: boolean): ValueLayout {
    const long = text.length > 6;

    if (captioned) {
        return { y: long ? 63 : 64, fontSize: long ? 17 : 22 };
    }

    return { y: long ? 66 : 68, fontSize: long ? 17 : 22 };
}

/**
 * A circular percentage gauge, as on the console and the admin node cards. The ring draws itself in
 * and eases between readings, unless the viewer prefers reduced motion.
 *
 * @example
 * <RingGauge percent={cpu} caption='CPU' color='primary' />
 * <RingGauge percent={memory} caption='RAM' color='accent' size={78} />
 * <RingGauge percent={null} caption='DISK' color='cyan' />
 */
function CoreRingGauge({
    percent,
    value,
    caption,
    color = 'primary',
    size = 96,
    stroke = 11,
    warningAt = 80,
    dangerAt = 90,
    label,
    className,
}: RingGaugeProps) {
    const known = percent !== null && Number.isFinite(percent);
    const filled = known ? Math.min(Math.max(percent, 0), 100) : 0;
    const level = ringGaugeLevel(known ? percent : null, warningAt, dangerAt);
    const ui = useSkin('RingGauge', { color, level, unavailable: !known });
    const text = value ?? (known ? `${Math.round(percent)}%` : '—');
    const radius = CENTRE - Math.max(stroke, 1) / 2 - 4.5;
    const layout = valueLayout(text, !!caption);

    return (
        <svg
            {...ui('root', className)}
            viewBox={`0 0 ${BOX} ${BOX}`}
            width={size}
            height={size}
            role='img'
            aria-label={label ?? [caption, text].filter(Boolean).join(' ')}
        >
            <circle {...ui('track')} cx={CENTRE} cy={CENTRE} r={radius} fill='none' strokeWidth={stroke} />
            {/* Below half a percent the round line cap would draw a lone dot. */}
            {filled >= 0.5 && (
                <circle
                    {...ui('indicator')}
                    cx={CENTRE}
                    cy={CENTRE}
                    r={radius}
                    fill='none'
                    strokeWidth={stroke}
                    strokeLinecap='round'
                    pathLength={100}
                    strokeDasharray='100 100'
                    strokeDashoffset={100 - filled}
                    transform={`rotate(-90 ${CENTRE} ${CENTRE})`}
                />
            )}
            <text {...ui('value')} x={CENTRE} y={layout.y} textAnchor='middle' fontSize={layout.fontSize}>
                {text}
            </text>
            {caption && (
                <text {...ui('caption')} x={CENTRE} y={82} textAnchor='middle' fontSize={11}>
                    {caption}
                </text>
            )}
        </svg>
    );
}

const RingGauge = replaceable('RingGauge', CoreRingGauge);

export default RingGauge;

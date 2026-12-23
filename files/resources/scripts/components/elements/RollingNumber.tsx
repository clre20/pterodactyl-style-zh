import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { motionAllowed } from '@/lib/motion';
import { isString } from '@/lib/objects';

export interface RollingNumberProps {
    /** The reading to show; the display counts from the previous one to it. */
    value: number;
    /** The text for a value, without its unit, such as `v => v.toFixed(1)`. */
    format: (value: number) => string;
    /** Shown after the number, smaller and muted. */
    unit?: ReactNode;
    className?: string;
}

interface Frame {
    readonly value: number;
    readonly text: string;
    /** The text before this step; the digits that differ roll. */
    readonly previous: string;
    readonly direction: 'up' | 'down' | null;
    /** Counts steps, so every step's rolling digits start their animation afresh. */
    readonly step: number;
}

const STEPS = 9;
const STEP_MS = 70;

/** Fast start, gentle stop, so the count settles on the new reading. */
const easeOutCubic = (progress: number) => 1 - (1 - progress) ** 3;

/** The reading as one piece of text for assistive technology: "42.5%", "512 MiB". */
const spoken = (text: string, unit: ReactNode) => {
    if (!isString(unit)) {
        return text;
    }

    return /^[A-Za-z]/.test(unit) ? `${text} ${unit}` : `${text}${unit}`;
};

const blank = (char: string | undefined) => (char === undefined || char === ' ' ? ' ' : char);

/**
 * A number that counts to each new reading in a few quick steps, the changed digits rolling up when it
 * rises and down when it falls, like a meter. Under reduced motion it shows the new reading at once.
 *
 * @example
 * <RollingNumber value={cpu} format={(v) => v.toFixed(1)} unit='%' />
 */
export default function RollingNumber({ value, format, unit, className }: RollingNumberProps) {
    const formatRef = useRef(format);

    formatRef.current = format;
    const [frame, setFrame] = useState<Frame>(() => {
        const text = format(value);

        return { value, text, previous: text, direction: null, step: 0 };
    });
    const frameRef = useRef(frame);

    frameRef.current = frame;

    useEffect(() => {
        const start = frameRef.current.value;
        const advance = (next: number) =>
            setFrame((current) => {
                const text = formatRef.current(next);

                if (text === current.text) {
                    return { ...current, value: next, previous: text, direction: null };
                }

                return {
                    value: next,
                    text,
                    previous: current.text,
                    direction: next > current.value ? 'up' : 'down',
                    step: current.step + 1,
                };
            });

        if (start === value || !motionAllowed()) {
            setFrame((current) => {
                const text = formatRef.current(value);

                return { value, text, previous: text, direction: null, step: current.step };
            });

            return;
        }

        let step = 0;
        const timer = window.setInterval(() => {
            step += 1;
            advance(step >= STEPS ? value : start + (value - start) * easeOutCubic(step / STEPS));

            if (step >= STEPS) {
                window.clearInterval(timer);
            }
        }, STEP_MS);

        return () => window.clearInterval(timer);
    }, [value]);

    const { text, previous, direction, step } = frame;
    // Digits line up from the right, so each place rolls in its own column.
    const width = Math.max(text.length, previous.length);
    const after = text.padStart(width, ' ');
    const before = previous.padStart(width, ' ');

    return (
        <span className={cn('inline-flex items-baseline tabular-nums', className)}>
            <span aria-hidden>
                {direction === null
                    ? text
                    : [...after].map((char, index) => {
                          const from = before[index];

                          if (char === from) {
                              return char === ' ' ? null : <span key={index}>{char}</span>;
                          }

                          // Rising: the old digit leaves upwards and the new one follows from below.
                          // Falling: the new digit drops in from above.
                          const [top, bottom] = direction === 'up' ? [from, char] : [char, from];

                          return (
                              <span key={`${index}-${step}`} data-ui='rolling-digit' data-direction={direction}>
                                  <span>{blank(top)}</span>
                                  <span>{blank(bottom)}</span>
                              </span>
                          );
                      })}
            </span>
            <span className='sr-only'>{spoken(format(value), unit)}</span>
            {unit !== undefined && <small className='ml-1 text-xs font-medium text-muted-foreground'>{unit}</small>}
        </span>
    );
}

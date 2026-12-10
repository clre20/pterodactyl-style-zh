import { useEffect, useRef, useState } from 'react';

/** The count-up on first mount, matching `--motion-slower`. */
export const COUNT_UP_MS = 900;
/** The tween between later readings, so live values glide instead of jumping. */
export const COUNT_TWEEN_MS = 300;

/**
 * Whether the theme may animate: never during tests or server rendering, nor when the viewer asks
 * for reduced motion. Values then show at once.
 */
export function motionAllowed(): boolean {
    if (import.meta.env.MODE === 'test') {
        return false;
    }

    // Undefined while rendering on the server.
    const reduced = globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)');

    return reduced !== undefined && !reduced.matches;
}

/** Fast start, long settle: the curve of `--ease-out`, close enough for numbers. */
export const easeOutExpo = (progress: number): number => (progress >= 1 ? 1 : 1 - 2 ** (-10 * progress));

/** Overshoots by a few percent before settling: the feel of `--ease-spring`. */
export const easeOutBack = (progress: number): number => {
    const overshoot = 1.4;
    const t = progress - 1;

    return 1 + (overshoot + 1) * t ** 3 + overshoot * t ** 2;
};

export interface CountUpOptions {
    /** The first count-up from 0, in milliseconds. */
    duration?: number;
    /** The glide between later values, in milliseconds. */
    tweenDuration?: number;
    /** False shows the value at once. */
    enabled?: boolean;
    /** Maps time progress (0–1) to value progress; defaults to {@link easeOutExpo}. */
    easing?: (progress: number) => number;
}

/**
 * The value to show for a number that counts up from 0 the first time it is non-zero, then glides
 * to each new value; a live update never restarts from 0. The animation is cancelled on unmount,
 * and the value shows at once under reduced motion.
 *
 * @example
 * const shown = useCountUp(servers);
 * return <span>{Math.round(shown)}</span>;
 */
export function useCountUp(
    target: number,
    {
        duration = COUNT_UP_MS,
        tweenDuration = COUNT_TWEEN_MS,
        enabled = true,
        easing = easeOutExpo,
    }: CountUpOptions = {}
): number {
    const animate = enabled && Number.isFinite(target) && motionAllowed();
    const [shown, setShown] = useState(() => (animate ? 0 : target));
    const current = useRef(animate ? 0 : target);
    // The long count-up happens once, on the first non-zero value.
    const counted = useRef(!animate);

    useEffect(() => {
        if (!animate) {
            current.current = target;
            counted.current = true;
            setShown(target);

            return;
        }

        const from = current.current;

        if (from === target) {
            return;
        }

        const length = counted.current ? tweenDuration : duration;

        counted.current = true;

        let start: number | null = null;
        let frame = requestAnimationFrame(function step(now) {
            start ??= now;
            const progress = Math.min(1, (now - start) / length);

            current.current = from + (target - from) * easing(progress);
            setShown(current.current);

            if (progress < 1) {
                frame = requestAnimationFrame(step);
            }
        });

        return () => cancelAnimationFrame(frame);
        // The easing is read when a run starts; a new function each render must not restart it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [animate, target, duration, tweenDuration]);

    return animate ? shown : target;
}

/** A number inside text, such as the "12.1" of "12.1 GiB", with what surrounds it. */
export interface CountUpParts {
    prefix: string;
    value: number;
    suffix: string;
    decimals: number;
    grouped: boolean;
}

const NUMBER = /-?\d[\d,]*(?:\.\d+)?/;

/** Splits text around its first number; null when there is none to animate. */
export function countUpParts(text: string): CountUpParts | null {
    const match = NUMBER.exec(text);

    if (!match) {
        return null;
    }

    const raw = match[0];
    const value = Number(raw.replaceAll(',', ''));

    if (!Number.isFinite(value)) {
        return null;
    }

    const dot = raw.indexOf('.');

    return {
        prefix: text.slice(0, match.index),
        value,
        suffix: text.slice(match.index + raw.length),
        decimals: dot === -1 ? 0 : raw.length - dot - 1,
        grouped: raw.includes(','),
    };
}

/** Writes a value back in the shape of the parts it came from. */
export function formatCountUp(parts: CountUpParts, value: number): string {
    const number = parts.grouped
        ? value.toLocaleString('en-US', {
              minimumFractionDigits: parts.decimals,
              maximumFractionDigits: parts.decimals,
          })
        : value.toFixed(parts.decimals);

    return `${parts.prefix}${number}${parts.suffix}`;
}

/**
 * Text whose number counts up, keeping its unit and format: "12.1 GiB" counts 0.0 GiB → 12.1 GiB.
 * When the unit changes ("999 MiB" → "1.0 GiB") the number jumps rather than gliding across units.
 */
export function useCountUpText(text: string, options?: CountUpOptions): string {
    const parts = countUpParts(text);
    const unit = parts ? `${parts.prefix}\u0000${parts.suffix}` : null;
    const lastUnit = useRef(unit);
    // A new unit or format starts a new run, so the number never glides between units.
    const sameUnit = lastUnit.current === unit;

    lastUnit.current = unit;

    const shown = useCountUp(parts?.value ?? 0, {
        ...options,
        enabled: (options?.enabled ?? true) && parts !== null && sameUnit,
    });

    return parts ? formatCountUp(parts, shown) : text;
}

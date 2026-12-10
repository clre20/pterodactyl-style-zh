import { useSyncExternalStore } from 'react';

/**
 * The panel-wide spring behind every "springy" animation (Admin → Settings → Appearance → bounce).
 *
 * A damped spring (mass 1) is simulated once per bounce value and turned into:
 * - a CSS `linear()` easing set on <html> as `--motion-spring-easing`, which motion.css reads into
 *   `--ease-spring`, with `--motion-spring-time` (how long the spring takes to settle) and `--motion-travel`
 *   (how far entrances and lifts move);
 * - an easing function for animations driven from JavaScript (requestAnimationFrame).
 *
 * Bounce 0 is critically damped (no overshoot); 100 is barely damped and wobbles many times.
 * Reduced motion is handled by motion.css, which zeroes every duration whatever the bounce.
 */

export const MIN_BOUNCE = 0;
export const MAX_BOUNCE = 100;
/** The panel's original feel: a single visible overshoot. */
export const DEFAULT_BOUNCE = 40;

/** Never shorter than this, so a stiff spring still reads as motion. */
const MIN_DURATION = 320;
/** Never longer than this, however long a loose spring would take to settle. */
const MAX_DURATION = 2600;
/** Settled once it stays within this of the target. */
const REST = 0.005;
/** Points in the CSS `linear()` easing, more for longer (wobblier) springs. */
const MIN_POINTS = 32;
const MAX_POINTS = 64;

export interface Spring {
    /** 0–100. */
    readonly bounce: number;
    /** 1 is critically damped; lower oscillates. */
    readonly dampingRatio: number;
    /** How long the spring takes to settle, in milliseconds. */
    readonly duration: number;
    /** Multiplier for entrance and hover travel distances. */
    readonly travel: number;
    /** Maps time progress (0–1) to value progress; overshoots past 1 when the spring bounces. */
    readonly easing: (progress: number) => number;
    /** A CSS `linear(…)` easing that follows {@link easing}. */
    readonly linear: string;
    /** A `cubic-bezier(…)` stand-in for browsers without `linear()`. */
    readonly fallback: string;
}

/** A whole number from 0 to 100; anything that is not a finite number means the default. */
export const clampBounce = (value: number | undefined): number =>
    value !== undefined && Number.isFinite(value)
        ? Math.min(MAX_BOUNCE, Math.max(MIN_BOUNCE, Math.round(value)))
        : DEFAULT_BOUNCE;

/** 0 → 1 (critical), 40 → ≈0.55, 100 → 0.08. */
export const dampingRatioFor = (bounce: number): number => 1 - 0.92 * (clampBounce(bounce) / MAX_BOUNCE) ** 0.78;

/** Natural frequency in rad/s; a little stiffer when bouncier, so the wobbles stay lively. */
const frequencyFor = (bounce: number): number => 14 + (6 * clampBounce(bounce)) / MAX_BOUNCE;

/** Entrance distances: a little shorter when calm, much longer when wild. */
const travelFor = (bounce: number): number =>
    bounce <= DEFAULT_BOUNCE ? 0.7 + 0.0075 * bounce : 1 + 0.02 * (bounce - DEFAULT_BOUNCE);

/** Position (0 → 1) of a spring released at 0 towards 1, after `t` seconds. */
function position(t: number, zeta: number, omega: number): number {
    if (zeta >= 1) {
        return 1 - Math.exp(-omega * t) * (1 + omega * t);
    }

    const damped = omega * Math.sqrt(1 - zeta * zeta);

    return 1 - Math.exp(-zeta * omega * t) * (Math.cos(damped * t) + ((zeta * omega) / damped) * Math.sin(damped * t));
}

const round = (value: number): string => String(Math.round(value * 1000) / 1000);

const cache = new Map<number, Spring>();

/** The spring for a bounce value (0–100). Pure and memoised, so previews can use any value. */
export function springFor(value: number): Spring {
    const bounce = clampBounce(value);
    const cached = cache.get(bounce);

    if (cached) {
        return cached;
    }

    const zeta = dampingRatioFor(bounce);
    const omega = frequencyFor(bounce);

    let settled = 0;

    for (let ms = 0; ms <= MAX_DURATION; ms += 4) {
        if (Math.abs(1 - position(ms / 1000, zeta, omega)) > REST) {
            settled = ms;
        }
    }

    const duration = Math.min(MAX_DURATION, Math.max(MIN_DURATION, settled + 4));

    const easing = (progress: number): number => {
        if (!(progress > 0)) {
            return 0;
        }

        if (progress >= 1) {
            return 1;
        }

        const value = position((progress * duration) / 1000, zeta, omega);
        // A spring cut short by MAX_DURATION eases into the target instead of jumping at the end.
        const tail = Math.min(1, Math.max(0, (progress - 0.8) / 0.2));
        const blend = tail * tail * (3 - 2 * tail);

        return value + (1 - value) * blend;
    };

    const points = Math.min(MAX_POINTS, Math.max(MIN_POINTS, Math.ceil(duration / 40)));
    const samples: string[] = [];

    for (let i = 0; i <= points; i++) {
        samples.push(round(easing(i / points)));
    }

    const spring: Spring = {
        bounce,
        dampingRatio: zeta,
        duration,
        travel: travelFor(bounce),
        easing,
        linear: `linear(${samples.join(', ')})`,
        fallback: `cubic-bezier(0.34, ${round(1 + (1.4 * bounce) / MAX_BOUNCE)}, 0.64, 1)`,
    };

    cache.set(bounce, spring);

    return spring;
}

let linearSupported: boolean | undefined;

/** Whether the browser understands CSS `linear()` easings. */
export function supportsLinearEasing(): boolean {
    linearSupported ??= globalThis.CSS?.supports?.('transition-timing-function', 'linear(0, 1)') ?? false;

    return linearSupported;
}

/** The CSS easing for a spring: `linear()` where supported, otherwise a cubic-bezier with matching overshoot. */
export const springCssEasing = (spring: Spring): string => (supportsLinearEasing() ? spring.linear : spring.fallback);

let current: Spring = springFor(DEFAULT_BOUNCE);
const listeners = new Set<() => void>();

/** The panel's spring right now. */
export const getSpring = (): Spring => current;

const subscribe = (listener: () => void) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
};

/** The panel's spring; re-renders when the admin changes the bounce. */
export const useSpring = (): Spring => useSyncExternalStore(subscribe, getSpring, getSpring);

/**
 * Makes `bounce` the panel's spring: sets the custom properties motion.css reads on <html> (inline, so
 * they outrank the stylesheet defaults) and tells animations driven from JavaScript.
 */
export function applySpring(bounce: number): void {
    const next = springFor(bounce);

    if ('document' in globalThis) {
        const style = document.documentElement.style;

        style.setProperty('--motion-spring-easing', springCssEasing(next));
        style.setProperty('--motion-spring-time', `${next.duration}ms`);
        style.setProperty('--motion-travel', String(Math.round(next.travel * 100) / 100));
    }

    if (next === current) {
        return;
    }

    current = next;

    for (const listener of listeners) {
        listener();
    }
}

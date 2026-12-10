import { describe, expect, it } from 'vitest';
import { clampBounce, DEFAULT_BOUNCE, springFor } from '@/lib/spring';

const sample = (bounce: number, steps = 400) =>
    Array.from({ length: steps + 1 }, (_, i) => springFor(bounce).easing(i / steps));

/** How many times the curve crosses the target on the way to rest. */
const crossings = (values: number[]) => values.slice(1).filter((value, i) => (values[i] - 1) * (value - 1) < 0).length;

describe('springFor', () => {
    it('never overshoots at 0', () => {
        expect(Math.max(...sample(0))).toBeLessThanOrEqual(1);
    });

    it('overshoots once or twice by default and wobbles many times at 100', () => {
        expect(Math.max(...sample(DEFAULT_BOUNCE))).toBeGreaterThan(1.05);
        expect(crossings(sample(DEFAULT_BOUNCE))).toBeLessThanOrEqual(3);
        expect(Math.max(...sample(100))).toBeGreaterThan(1.5);
        expect(crossings(sample(100))).toBeGreaterThanOrEqual(8);
    });

    it('starts at 0, ends at 1 and takes longer when bouncier', () => {
        for (const bounce of [0, 40, 100]) {
            const spring = springFor(bounce);

            expect(spring.easing(0)).toBe(0);
            expect(spring.easing(1)).toBe(1);
            expect(spring.linear).toMatch(/^linear\(0, [\d., -]+, 1\)$/);
        }

        expect(springFor(100).duration).toBeGreaterThan(springFor(40).duration);
        expect(springFor(100).travel).toBeGreaterThan(springFor(0).travel);
    });

    it('clamps the bounce', () => {
        expect(clampBounce(-5)).toBe(0);
        expect(clampBounce(250)).toBe(100);
        expect(clampBounce(Number.NaN)).toBe(DEFAULT_BOUNCE);
        expect(clampBounce(undefined)).toBe(DEFAULT_BOUNCE);
    });
});

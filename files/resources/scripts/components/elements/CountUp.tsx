import type React from 'react';
import { useCountUpText, type CountUpOptions } from '@/lib/motion';
import { isFiniteNumber, isString } from '@/lib/objects';

export interface CountUpProps extends CountUpOptions {
    /** A number, or text with a number such as "12.1 GiB"; anything else shows as it is. */
    value: React.ReactNode;
}

/**
 * A value whose number counts up from 0 on first show and glides between later readings, keeping
 * its unit and format. Shows at once under reduced motion.
 *
 * @example
 * <CountUp value={servers} />
 * <CountUp value={bytesToString(memory)} />
 */
export default function CountUp({ value, ...options }: CountUpProps) {
    const animatable = isFiniteNumber(value) || isString(value);
    const text = useCountUpText(animatable ? String(value) : '', {
        ...options,
        enabled: animatable && options.enabled !== false,
    });

    return animatable ? text : value;
}

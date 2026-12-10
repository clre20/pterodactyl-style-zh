import { useEffect, useState } from 'react';

/** How long a change stays flagged: a little longer than the slowest state animation in assets/motion-state.css. */
export const CHANGE_FLASH_MS = 1100;

export interface ChangeFlash<T> {
    /** True for one animation cycle after `value` changed; never on the first render. */
    readonly changed: boolean;
    /** The value before the change, while `changed` is true. */
    readonly from: T | undefined;
}

/**
 * Flags a change of `value` for one animation cycle, so a state change can animate while the first
 * render does not. Spread the result onto an element as `data-changed` / `data-changed-from` and key the
 * animation on those attributes in CSS.
 *
 * @example
 * const flash = useChangeFlash(state);
 * <div data-state={state} data-changed={flash.changed || undefined} data-changed-from={flash.from} />
 */
export function useChangeFlash<T>(value: T, duration = CHANGE_FLASH_MS): ChangeFlash<T> {
    const [seen, setSeen] = useState(value);
    const [flash, setFlash] = useState<{ from: T } | null>(null);

    // Adjusting state during render (not in an effect) so the attribute lands in the same commit as the change.
    if (!Object.is(seen, value)) {
        setSeen(value);
        setFlash({ from: seen });
    }

    useEffect(() => {
        if (!flash) {
            return;
        }

        const timer = window.setTimeout(() => setFlash(null), duration);

        return () => window.clearTimeout(timer);
    }, [flash, duration]);

    return { changed: flash !== null, from: flash?.from };
}

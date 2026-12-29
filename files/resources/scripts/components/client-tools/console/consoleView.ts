import { useSyncExternalStore } from 'react';
import { readStored, writeStored } from '../storage';

/**
 * How the console is shown: the size of its text, and whether it fills the window. The size is
 * remembered on this device; filling the window lasts until it is closed or the page changes.
 */
export const FONT_SCALES = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2] as const;
const DEFAULT_SCALE_INDEX = 2;
const SCALE_KEY = 'panel:console:font-scale';

const isScaleIndex = <V>(value: V): value is V & number =>
    Number.isInteger(value) && Number(value) >= 0 && Number(value) < FONT_SCALES.length;

let scaleIndex = readStored<number>(SCALE_KEY, DEFAULT_SCALE_INDEX, isScaleIndex);
let expanded = false;
const listeners = new Set<() => void>();

const notify = () => {
    for (const listener of listeners) {
        listener();
    }
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
};

export const consoleView = {
    subscribe,
    scale: (): number => FONT_SCALES[scaleIndex] ?? 1,
    scaleIndex: () => scaleIndex,
    canShrink: () => scaleIndex > 0,
    canGrow: () => scaleIndex < FONT_SCALES.length - 1,
    /** Moves the text size one step; 0 puts it back to the default. */
    zoom(step: -1 | 0 | 1) {
        const next =
            step === 0 ? DEFAULT_SCALE_INDEX : Math.min(FONT_SCALES.length - 1, Math.max(0, scaleIndex + step));

        if (next !== scaleIndex) {
            scaleIndex = next;
            writeStored(SCALE_KEY, next);
            notify();
        }
    },
    expanded: () => expanded,
    setExpanded(next: boolean) {
        if (next !== expanded) {
            expanded = next;
            notify();
        }
    },
};

export const useConsoleFontScale = () => useSyncExternalStore(subscribe, consoleView.scale);

export const useConsoleExpanded = () => useSyncExternalStore(subscribe, consoleView.expanded);

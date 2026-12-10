import React, { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

/** What marks the selected item of a navigation, tab bar or segmented toggle. */
export const SLIDING_INDICATOR_SELECTOR =
    "[data-status='active'], [aria-current='page'], [aria-pressed='true'], [aria-selected='true'], [data-active]";

/** Attributes whose change can move the selection or the items. */
const WATCHED_ATTRIBUTES = [
    'class',
    'hidden',
    'data-status',
    'data-active',
    'data-overflowed',
    'data-collapsed',
    'aria-current',
    'aria-pressed',
    'aria-selected',
];

/** A tab bar that each tab's route renders anew slides on from where the last one left off, if it was just now. */
const REMEMBER_FOR = 1500;

interface Box {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

const memory = new Map<string, { box: Box; at: number }>();

export interface SlidingIndicatorOptions {
    /** The selected item within the indicator's parent; the first one that is displayed wins. */
    readonly selector?: string;
    /** Names the bar, so a bar that is unmounted and mounted again slides from its previous item. */
    readonly memoryKey?: string;
}

/** The item's box relative to the host's padding box, ignoring transforms (such as a pressed item's scale). */
function measure(host: HTMLElement, item: HTMLElement): Box {
    let x = 0;
    let y = 0;
    let node: HTMLElement | null = item;

    while (node && node !== host) {
        x += node.offsetLeft;
        y += node.offsetTop;
        node = node.offsetParent as HTMLElement | null;
    }

    if (node !== host) {
        // The host is not the item's offset parent (it is unpositioned, or another element is in between).
        const hostRect = host.getBoundingClientRect();
        const rect = item.getBoundingClientRect();

        x = rect.left - hostRect.left - host.clientLeft + host.scrollLeft;
        y = rect.top - hostRect.top - host.clientTop + host.scrollTop;
    }

    return { x, y, width: item.offsetWidth, height: item.offsetHeight };
}

function place(indicator: HTMLElement, box: Box, radius: string, animate: boolean) {
    const { style } = indicator;

    if (!animate) {
        style.transition = 'none';
    }

    style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`;
    style.width = `${box.width}px`;
    style.height = `${box.height}px`;
    style.borderRadius = radius;

    if (!animate) {
        // Commit the jump before the transition comes back.
        void indicator.offsetWidth;
        style.transition = '';
    }
}

/** An indicator without a fill of its own (no theme styles it here) leaves the items to mark themselves. */
const isPainted = (indicator: HTMLElement) => {
    const style = getComputedStyle(indicator);

    return style.backgroundImage !== 'none' || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor);
};

/** Follows the selection of one host and moves its indicator over it. */
class IndicatorTracker {
    private target: HTMLElement | null = null;
    private shown = false;
    private last: Box | undefined;

    private readonly sizes = new ResizeObserver(() => this.update());
    private readonly mutations = new MutationObserver(() => this.update());

    constructor(
        private readonly indicator: HTMLElement,
        private readonly host: HTMLElement,
        private readonly selector: string,
        /** Where a remounted bar's indicator was, to slide on from there. */
        private from: Box | undefined
    ) {}

    start() {
        this.host.dataset.indicatorHost = '';
        this.update();
        this.mutations.observe(this.host, {
            subtree: true,
            childList: true,
            characterData: true,
            attributeFilter: WATCHED_ATTRIBUTES,
        });
        this.sizes.observe(this.host);
    }

    /** Where the indicator is drawn right now, mid-slide included, for the next mount of a remembered bar. */
    current(): Box | undefined {
        if (!this.shown || !this.last) {
            return undefined;
        }

        const { m41, m42 } = new DOMMatrixReadOnly(getComputedStyle(this.indicator).transform);

        return { ...this.last, x: m41, y: m42 };
    }

    stop() {
        this.mutations.disconnect();
        this.sizes.disconnect();
        this.release();
        delete this.host.dataset.indicatorHost;
    }

    private release() {
        if (this.target) {
            delete this.target.dataset.indicatorTarget;
            this.sizes.unobserve(this.target);
            this.target = null;
        }
    }

    private hide() {
        this.release();

        if (this.shown) {
            delete this.indicator.dataset.visible;
            this.shown = false;
        }
    }

    private update() {
        const { indicator, host } = this;
        const next =
            [...host.querySelectorAll<HTMLElement>(this.selector)].find(
                (element) => element !== indicator && element.offsetParent !== null
            ) ?? null;

        if (!next || !isPainted(indicator)) {
            this.hide();

            return;
        }

        if (next !== this.target) {
            this.release();
            this.target = next;
            next.dataset.indicatorTarget = '';
            this.sizes.observe(next);
        }

        const box = measure(host, next);
        const radius = getComputedStyle(next).borderRadius;

        if (!this.shown && this.from) {
            place(indicator, this.from, radius, false);
        }

        place(indicator, box, radius, this.shown || this.from !== undefined);
        this.from = undefined;
        this.last = box;
        indicator.dataset.visible = '';
        this.shown = true;
    }
}

/**
 * Moves the element in `ref` over the selected item of its parent, so the highlight slides from item to
 * item instead of jumping. The selected item gets `data-indicator-target` while the indicator stands in
 * for its own highlight; the parent gets `data-indicator-host`. Measures only when the selection, the
 * items or their sizes change.
 */
export function useSlidingIndicator(
    ref: React.RefObject<HTMLElement | null>,
    { selector = SLIDING_INDICATOR_SELECTOR, memoryKey }: SlidingIndicatorOptions = {}
) {
    useLayoutEffect(() => {
        const indicator = ref.current;
        const host = indicator?.parentElement;

        if (!indicator || !host) {
            return;
        }

        const remembered = memoryKey ? memory.get(memoryKey) : undefined;
        const tracker = new IndicatorTracker(
            indicator,
            host,
            selector,
            remembered && performance.now() - remembered.at < REMEMBER_FOR ? remembered.box : undefined
        );

        tracker.start();

        return () => {
            const box = memoryKey ? tracker.current() : undefined;

            tracker.stop();

            if (memoryKey && box) {
                memory.set(memoryKey, { box, at: performance.now() });
            }
        };
    }, [ref, selector, memoryKey]);
}

export interface SlidingIndicatorProps extends SlidingIndicatorOptions {
    /** The indicator's fill, such as `bg-primary/20`; a theme can also style `[data-motion-indicator]`. */
    readonly className?: string;
}

/**
 * A highlight that slides to the selected item of its parent element: render it as a child of the
 * bar, give it a fill, and the items lose their own selected background while it is shown. It does
 * nothing until it can measure (and so nothing in tests), and it jumps when motion is reduced.
 *
 * @example
 * <div role='group' className='flex gap-1'>
 *     <SlidingIndicator className='rounded-lg bg-primary/20' />
 *     <button aria-pressed={view === 'list'}>…</button>
 *     <button aria-pressed={view === 'card'}>…</button>
 * </div>
 */
export default function SlidingIndicator({ className, ...options }: SlidingIndicatorProps) {
    const ref = useRef<HTMLSpanElement>(null);

    useSlidingIndicator(ref, options);

    return <span ref={ref} aria-hidden data-motion-indicator='' className={cn(className)} />;
}

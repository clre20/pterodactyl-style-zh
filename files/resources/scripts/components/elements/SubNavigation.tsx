import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { __ } from '@/i18n';
import SlidingIndicator from '@/components/elements/SlidingIndicator';
import NavigationLabel from '@/extensions/NavigationLabel';
import {
    Navigation,
    NavigationLink,
    navItemKey,
    useActiveNavItem,
    type NavItem,
    type NavItemState,
} from '@/views/navigation';

const subNavigationClass = [
    'w-full bg-card shadow-sm',
    // The row scrolls sideways (without a visible scrollbar) when the items do not fit; they never wrap or shrink.
    '[&>div]:mx-auto [&>div]:flex [&>div]:max-w-panel [&>div]:items-center [&>div]:px-3 [&>div]:text-sm',
    '[&>div]:overflow-x-auto [&>div]:overflow-y-hidden [&>div]:overscroll-x-contain [&>div]:[scrollbar-width:none] [&>div::-webkit-scrollbar]:hidden',
    '[&>div>a]:inline-block [&>div>a]:flex-none [&>div>a]:py-3 [&>div>a]:px-4 [&>div>a]:text-muted-foreground [&>div>a]:no-underline [&>div>a]:whitespace-nowrap [&>div>a]:transition-colors [&>div>a]:duration-150',
    '[&>div>div]:inline-block [&>div>div]:flex-none [&>div>div]:py-3 [&>div>div]:px-4 [&>div>div]:text-muted-foreground [&>div>div]:no-underline [&>div>div]:whitespace-nowrap [&>div>div]:transition-colors [&>div>div]:duration-150',
    '[&>div>a:not(:first-of-type)]:ml-2 [&>div>div:not(:first-of-type)]:ml-2',
    '[&>div>a:hover]:text-foreground [&>div>div:hover]:text-foreground',
    '[&>div>a:active]:text-foreground [&>div>a.active]:text-foreground [&>div>a[data-status=active]]:text-foreground',
    '[&>div>div:active]:text-foreground [&>div>div.active]:text-foreground [&>div>div[data-status=active]]:text-foreground',
    '[&>div>a:active]:shadow-navigation-active [&>div>a.active]:shadow-navigation-active [&>div>a[data-status=active]]:shadow-navigation-active',
    '[&>div>div:active]:shadow-navigation-active [&>div>div.active]:shadow-navigation-active [&>div>div[data-status=active]]:shadow-navigation-active',
].join(' ');

// Applies when `<html data-sub-navigation="side">` is set (lg and up).
const sideNavigationClass = [
    'side-navigation:sticky side-navigation:top-0 side-navigation:max-h-dvh side-navigation:w-sidebar side-navigation:shrink-0',
    'side-navigation:overflow-x-visible side-navigation:overflow-y-auto side-navigation:bg-transparent side-navigation:px-4 side-navigation:py-6 side-navigation:shadow-none',
    'side-navigation:[&>div]:flex-col side-navigation:[&>div]:items-stretch side-navigation:[&>div]:gap-0.5 side-navigation:[&>div]:px-0 side-navigation:[&>div]:overflow-visible',
    'side-navigation:[&>div>a]:block side-navigation:[&>div>a]:rounded-md side-navigation:[&>div>a]:px-3 side-navigation:[&>div>a]:py-2',
    'side-navigation:[&>div>div]:block side-navigation:[&>div>div]:rounded-md side-navigation:[&>div>div]:px-3 side-navigation:[&>div>div]:py-2',
    'side-navigation:[&>div>a:not(:first-of-type)]:ml-0 side-navigation:[&>div>div:not(:first-of-type)]:ml-0',
    'side-navigation:[&>div>a:hover]:bg-card side-navigation:[&>div>div:hover]:bg-card',
    'side-navigation:[&>div>a:active]:bg-popover side-navigation:[&>div>a.active]:bg-popover side-navigation:[&>div>a[data-status=active]]:bg-popover',
    'side-navigation:[&>div>div:active]:bg-popover side-navigation:[&>div>div.active]:bg-popover side-navigation:[&>div>div[data-status=active]]:bg-popover',
    'side-navigation:[&>div>a:hover]:shadow-none side-navigation:[&>div>a:active]:shadow-none side-navigation:[&>div>a.active]:shadow-none side-navigation:[&>div>a[data-status=active]]:shadow-none',
    'side-navigation:[&>div>div:hover]:shadow-none side-navigation:[&>div>div:active]:shadow-none side-navigation:[&>div>div.active]:shadow-none side-navigation:[&>div>div[data-status=active]]:shadow-none',
].join(' ');

export interface SubNavigationItemState extends NavItemState {
    /** Always `'row'`: the bar scrolls sideways instead of moving items into a menu. */
    readonly placement: 'row' | 'menu';
}

export interface SubNavigationProps extends Omit<React.ComponentProps<'div'>, 'children'> {
    readonly items: readonly NavItem[];
    /** Rendered around the items, typically the area's navigation slots. */
    readonly before?: React.ReactNode;
    readonly after?: React.ReactNode;
    /** @deprecated Ignored: every item stays in the row, which scrolls sideways when it does not fit. */
    readonly canOverflow?: (item: NavItem) => boolean;
    /** The content of an item's link; by default its icon, label and badge. */
    readonly renderItem?: (item: NavItem, state: SubNavigationItemState) => React.ReactNode;
}

/** How far the edge fades reach into the row, in ems of the row's text. */
const FADE_EM = 1.5;
/** The selected item, as `NavigationLink` and `PanelLink` mark it. */
const ACTIVE_ITEM = "[data-status='active'], [aria-current='page']";
/** Wheel events closer together than this continue the same smooth scroll. */
const WHEEL_SETTLE = 250;

const defaultRender = (item: NavItem, state: SubNavigationItemState) => (
    <NavigationLabel label={item.label} group={item.group} icon={item.icon} badge={state.badge} />
);

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** How far the row can scroll sideways; zero when it fits, or when it is the sidebar column. */
const maxScroll = (row: HTMLElement) => {
    const max = row.scrollWidth - row.clientWidth;

    return max > 1 && getComputedStyle(row).overflowX !== 'visible' ? max : 0;
};

/** Fades the edges of the row that have items scrolled out of sight beyond them. */
function updateFades(row: HTMLElement) {
    const max = maxScroll(row);
    const start = max > 0 && row.scrollLeft > 1;
    const end = max > 0 && row.scrollLeft < max - 1;

    if (start === row.hasAttribute('data-scroll-start') && end === row.hasAttribute('data-scroll-end')) {
        return;
    }

    const fade = (on: boolean) => (on ? `${FADE_EM}em` : '0px');
    const mask =
        start || end
            ? `linear-gradient(to right, ${start ? 'transparent' : 'black'}, black ${fade(start)}, black calc(100% - ${fade(end)}), ${end ? 'transparent' : 'black'})`
            : '';

    row.style.maskImage = mask;
    row.style.setProperty('-webkit-mask-image', mask);
    row.toggleAttribute('data-scroll-start', start);
    row.toggleAttribute('data-scroll-end', end);
}

/** A wheel delta in pixels, from one in pixels, lines or pages. */
const wheelPixels = (event: WheelEvent, row: HTMLElement) => {
    if (event.deltaMode === 1) {
        return event.deltaY * 16;
    }

    return event.deltaMode === 2 ? event.deltaY * row.clientWidth : event.deltaY;
};

/**
 * Keeps the edge fades current and turns a vertical mouse wheel over an overflowing row into
 * sideways scrolling, leaving the page to scroll once the row is at its end in that direction.
 */
function useScrollingRow(rowRef: React.RefObject<HTMLDivElement | null>) {
    useLayoutEffect(() => {
        const row = rowRef.current;

        if (!row) {
            return;
        }

        let frame = 0;
        let target = 0;
        let lastWheel = 0;

        const update = () => {
            frame = 0;
            updateFades(row);
        };

        const schedule = () => {
            frame ||= requestAnimationFrame(update);
        };

        const onWheel = (event: WheelEvent) => {
            // Trackpads and shift+wheel scroll sideways on their own; ctrl+wheel zooms.
            if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
                return;
            }

            const max = maxScroll(row);
            const now = performance.now();
            const from = now - lastWheel < WHEEL_SETTLE ? target : row.scrollLeft;
            const delta = wheelPixels(event, row);

            if (max === 0 || (delta > 0 && from >= max - 1) || (delta < 0 && from <= 1)) {
                return;
            }

            event.preventDefault();
            target = Math.min(max, Math.max(0, from + delta));
            lastWheel = now;
            row.scrollTo({ left: target, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        };

        const sizes = new ResizeObserver(schedule);
        const observeItems = () => {
            sizes.disconnect();
            sizes.observe(row);

            for (const child of row.children) {
                sizes.observe(child);
            }
        };

        const mutations = new MutationObserver(() => {
            observeItems();
            schedule();
        });

        observeItems();
        mutations.observe(row, { childList: true });
        row.addEventListener('scroll', schedule, { passive: true });
        row.addEventListener('wheel', onWheel, { passive: false });
        updateFades(row);

        return () => {
            cancelAnimationFrame(frame);
            sizes.disconnect();
            mutations.disconnect();
            row.removeEventListener('scroll', schedule);
            row.removeEventListener('wheel', onWheel);
        };
    }, [rowRef]);
}

/**
 * Scrolls the selected item to the middle of the row when it is not fully in sight: at once on
 * mount, smoothly when the selection changes. Only the row scrolls, never the page.
 */
/** Scrolls the row to centre `item` when it sits under a faded edge or out of sight. */
function reveal(row: HTMLElement, item: HTMLElement, smooth: boolean) {
    if (maxScroll(row) === 0) {
        return;
    }

    const rowBox = row.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    const fade = parseFloat(getComputedStyle(row).fontSize) * FADE_EM;

    if (itemBox.left >= rowBox.left + fade && itemBox.right <= rowBox.right - fade) {
        return;
    }

    const offset = itemBox.left + itemBox.width / 2 - (rowBox.left + rowBox.width / 2);

    row.scrollTo({ left: row.scrollLeft + offset, behavior: smooth ? 'smooth' : 'auto' });
}

function useRevealActive(rowRef: React.RefObject<HTMLDivElement | null>, activeKey: string | undefined) {
    const mounted = useRef(false);

    useLayoutEffect(() => {
        const row = rowRef.current;
        const smooth = mounted.current && !prefersReducedMotion();

        mounted.current = true;

        const item = row?.querySelector<HTMLElement>(ACTIVE_ITEM);

        if (row && item) {
            reveal(row, item, smooth);
        }
    }, [rowRef, activeKey]);

    // A tab reached with the keyboard comes out from under the faded edge too.
    useEffect(() => {
        const row = rowRef.current;

        if (!row) {
            return;
        }

        const onFocus = (event: FocusEvent) => {
            if (event.target instanceof HTMLElement && event.target !== row) {
                reveal(row, event.target, !prefersReducedMotion());
            }
        };

        row.addEventListener('focusin', onFocus);

        return () => row.removeEventListener('focusin', onFocus);
    }, [rowRef]);
}

/**
 * An area's horizontal navigation: one row of tabs that scrolls sideways when it does not fit (a
 * vertical mouse wheel over it included), its edges faded where tabs are out of sight, and the
 * selected tab scrolled into view. `<html data-sub-navigation="side">` turns it into a sidebar.
 */
const SubNavigation = ({
    items,
    before,
    after,
    canOverflow: _canOverflow,
    renderItem = defaultRender,
    className,
    ...props
}: SubNavigationProps) => {
    const rowRef = useRef<HTMLDivElement>(null);
    const current = useActiveNavItem(items);

    useScrollingRow(rowRef);
    useRevealActive(rowRef, current && navItemKey(current));

    return (
        <div
            role='navigation'
            aria-label={__('Navigation')}
            className={cn(subNavigationClass, sideNavigationClass, className)}
            {...props}
        >
            <div ref={rowRef}>
                <SlidingIndicator memoryKey={`sub-navigation:${items.map(navItemKey).join(',')}`} />
                {before}
                <Navigation items={items}>
                    {(item, state) => (
                        <NavigationLink item={item} data-nav-item={navItemKey(item)}>
                            {renderItem(item, { ...state, placement: 'row' })}
                        </NavigationLink>
                    )}
                </Navigation>
                {after}
            </div>
        </div>
    );
};

SubNavigation.displayName = 'SubNavigation';

export default SubNavigation;

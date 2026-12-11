/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createExtensionTestHost, type ExtensionTestHost } from '@/sdk/testing';
import { navItemDestination, type NavItem } from '@/views/navigation';
import SubNavigation from './SubNavigation';

interface Layout {
    /** The row's visible width and its content's width. */
    clientWidth: number;
    scrollWidth: number;
    scrollLeft: number;
}

let layout: Layout;
let host: ExtensionTestHost | undefined;
let scrollTo: ReturnType<typeof vi.fn<(options?: ScrollToOptions | number) => void>>;

const navItem = (label: string, order: number): NavItem => ({
    id: label.toLowerCase(),
    label,
    destination: navItemDestination(`/account/${label.toLowerCase()}`, {}),
    icon: null,
    group: null,
    order,
    exact: false,
    extensionId: order % 2 === 1 ? 'tabs' : undefined,
});

const labels = ['Console', 'Files', 'Databases', 'Schedules', 'Users', 'Backups'];

/** The scrolling row: the navigation's only child element. */
const row = () => screen.getByTestId('nav').firstElementChild as HTMLElement;

async function renderNavigation(path = '/account') {
    host = createExtensionTestHost({ path });

    await act(async () => {
        render(<SubNavigation data-testid='nav' items={labels.map(navItem)} />, { wrapper: host!.Wrapper });
    });
    await screen.findByTestId('nav');
}

const wheel = (deltaY: number, init: WheelEventInit = {}) => {
    const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true, ...init });

    row().dispatchEvent(event);

    return event;
};

describe('SubNavigation', () => {
    beforeEach(() => {
        layout = { clientWidth: 400, scrollWidth: 400, scrollLeft: 0 };
        scrollTo = vi.fn((options?: ScrollToOptions | number) => {
            // The row only ever scrolls with options.
            layout.scrollLeft = (options as ScrollToOptions | undefined)?.left ?? layout.scrollLeft;
        });
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                disconnect() {}
            }
        );
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => layout.clientWidth);
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => layout.scrollWidth);
        vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'get').mockImplementation(() => layout.scrollLeft);
        HTMLElement.prototype.scrollTo = scrollTo;
    });

    afterEach(() => {
        cleanup();
        host?.dispose();
        host = undefined;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
    });

    it('is a labelled navigation that keeps every item in one row, without a menu or toggle', async () => {
        await renderNavigation('/account/files');

        expect(screen.getByRole('navigation', { name: 'Navigation' })).toBe(screen.getByTestId('nav'));
        expect(
            screen
                .getAllByRole('link')
                .filter((link) => link.parentElement === row())
                .map((link) => link.textContent)
        ).toEqual(labels);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByRole('link', { name: 'Files' })).toHaveAttribute('data-status', 'active');
    });

    it('leaves the wheel to the page and draws no fades when the row fits', async () => {
        await renderNavigation();

        expect(wheel(100).defaultPrevented).toBe(false);
        expect(scrollTo).not.toHaveBeenCalled();
        expect(row()).not.toHaveAttribute('data-scroll-start');
        expect(row()).not.toHaveAttribute('data-scroll-end');
        expect(row().style.maskImage).toBe('');
    });

    it('scrolls an overflowing row sideways with a vertical wheel until it reaches the end', async () => {
        layout.scrollWidth = 700;
        await renderNavigation();

        expect(row()).toHaveAttribute('data-scroll-end');
        expect(row()).not.toHaveAttribute('data-scroll-start');

        expect(wheel(100).defaultPrevented).toBe(true);
        expect(scrollTo).toHaveBeenLastCalledWith({ left: 100, behavior: 'smooth' });

        // A wheel right after continues from where the last one was heading, up to the end.
        expect(wheel(500).defaultPrevented).toBe(true);
        expect(scrollTo).toHaveBeenLastCalledWith({ left: 300, behavior: 'smooth' });

        // At the end, the page scrolls on.
        expect(wheel(100).defaultPrevented).toBe(false);
        // Back towards the start is the row's again.
        expect(wheel(-100).defaultPrevented).toBe(true);
    });

    it('leaves horizontal, shift and ctrl wheels alone', async () => {
        layout.scrollWidth = 700;
        await renderNavigation();

        expect(wheel(10, { deltaX: 40 }).defaultPrevented).toBe(false);
        expect(wheel(100, { shiftKey: true }).defaultPrevented).toBe(false);
        expect(wheel(100, { ctrlKey: true }).defaultPrevented).toBe(false);
        expect(scrollTo).not.toHaveBeenCalled();
    });

    it('fades the edges that have items scrolled out of sight', async () => {
        layout.scrollWidth = 700;
        layout.scrollLeft = 150;
        await renderNavigation();

        expect(row()).toHaveAttribute('data-scroll-start');
        expect(row()).toHaveAttribute('data-scroll-end');
    });

    it('scrolls the row, and only the row, to bring the active item into view on mount', async () => {
        layout.scrollWidth = 900;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
            if (this.textContent === 'Backups' && this.tagName === 'A') {
                return DOMRect.fromRect({ x: 700, y: 0, width: 100, height: 40 });
            }

            return DOMRect.fromRect({ x: 0, y: 0, width: 400, height: 40 });
        });
        await renderNavigation('/account/backups');

        // The item's centre (750) moves to the row's (200).
        expect(scrollTo).toHaveBeenCalledWith({ left: 550, behavior: 'auto' });
        // Only the row scrolled, not the page or any other element.
        expect(scrollTo.mock.contexts).toEqual([row()]);
    });
});

import type { CompleteSkin, UiTone } from '@/sdk/theme';

export const card = {
    root: {
        // A dialog is a card too, so a card on one gets an outline to stand apart from it.
        base: 'bg-card rounded-xl border border-border in-data-[ui=dialog]:ring-1 in-data-[ui=dialog]:ring-border',
        variants: {
            titled: { true: 'shadow-md', false: 'p-4 shadow-lg relative' },
            loading: { true: 'relative' },
        },
    },
    header: {
        // A title row over a separator line, as the 1.x admin boxes had.
        base: 'bg-muted rounded-t-xl px-4 py-3 border-b border-border',
        variants: { actions: { true: 'flex items-center justify-between gap-3' } },
    },
    title: 'font-header text-base font-semibold tracking-normal text-foreground',
    icon: 'mr-2 text-muted-foreground',
    actions: 'flex shrink-0 items-center gap-2',
    body: 'p-4',
} satisfies CompleteSkin<'Card'>;

const statusFills = {
    neutral: 'bg-popover',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-destructive',
    info: 'bg-primary',
    accent: 'bg-accent',
} satisfies Record<UiTone, string>;

export const listRow = {
    root: {
        base: 'group relative flex rounded-xl no-underline text-foreground items-center bg-card p-4 border border-border overflow-hidden',
        variants: {
            interactive: {
                true: 'transition-[background-color,border-color,color,box-shadow] duration-150 hover:bg-popover hover:border-primary/40 active:bg-popover/80',
            },
        },
    },
    icon: 'flex w-16 items-center justify-center rounded-xl bg-popover p-3 ring-1 ring-border',
    title: 'text-lg wrap-break-word',
    description: 'text-sm text-muted-foreground wrap-break-word line-clamp-2',
    // A dot in the row's top right corner, drawn when the row is given a status.
    status: ({ status }) =>
        `absolute right-2 top-2 z-20 size-2 rounded-full opacity-90 transition-opacity duration-150 group-hover:opacity-100 ${statusFills[status ?? 'neutral']}`,
} satisfies CompleteSkin<'ListRow'>;

export const pageFooter = {
    root: 'page-width mb-4',
    text: 'text-center text-muted-foreground text-xs',
    link: 'no-underline text-muted-foreground hover:text-muted-foreground',
} satisfies CompleteSkin<'PageFooter'>;

export const pageHeading = {
    root: 'mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
    text: 'min-w-0',
    title: 'font-header text-2xl font-bold tracking-normal text-foreground sm:text-3xl',
    description: 'mt-1 text-sm leading-relaxed text-foreground/70',
    actions: 'shrink-0',
} satisfies CompleteSkin<'PageHeading'>;

import type { CompleteSkin, PrimitiveState } from '@/sdk/theme';

type StatusPillTone = PrimitiveState<'StatusPill'>['tone'];
type RingGaugeColor = PrimitiveState<'RingGauge'>['color'];
type WatermarkTone = PrimitiveState<'Watermark'>['tone'];

// The at-a-glance pieces of the old glass look: status pills, ring gauges, watermarked cards and stat tiles.

const pillTone = {
    success: 'border-success/35 bg-success/15 text-success',
    neutral: 'border-foreground/15 bg-foreground/5 text-muted-foreground',
    warning: 'border-warning/35 bg-warning/15 text-warning',
    danger: 'border-destructive/35 bg-destructive/15 text-destructive',
    info: 'border-accent/35 bg-accent/15 text-accent',
} satisfies Record<StatusPillTone, string>;

export const statusPill = {
    root: ({ tone }) =>
        `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs leading-5 ${pillTone[tone]}`,
    dot: {
        base: 'relative inline-block size-2 shrink-0 rounded-full bg-current',
        variants: {
            pulse: {
                // Transform and opacity only (keyframes in assets/motion-state.css), so it stays on the compositor.
                true: 'after:absolute after:inset-0 after:rounded-full after:bg-current after:will-change-[transform,opacity] after:animate-[ms-dot-breathe_2.4s_var(--ease-in-out)_infinite] motion-reduce:after:animate-none',
            },
        },
    },
} satisfies CompleteSkin<'StatusPill'>;

const ringStroke = {
    primary: 'stroke-primary',
    accent: 'stroke-accent',
    cyan: 'stroke-chart-1',
    success: 'stroke-success',
    neutral: 'stroke-muted-foreground',
} satisfies Record<RingGaugeColor, string>;

/** A reading past a threshold replaces the ring's colour. */
const levelStroke = { warning: 'stroke-warning', danger: 'stroke-destructive' };

export const ringGauge = {
    root: 'shrink-0 select-none',
    track: 'stroke-foreground/8',
    indicator: ({ color, level }) =>
        // RingGauge springs the arc itself; a CSS transition on the offset would lag behind it.
        `transition-[stroke] duration-600 ease-out motion-reduce:transition-none ${
            level === 'normal' ? ringStroke[color] : levelStroke[level]
        }`,
    value: ({ unavailable }) =>
        `font-semibold tabular-nums ${unavailable ? 'fill-muted-foreground' : 'fill-foreground'}`,
    caption: 'fill-muted-foreground tracking-wide',
} satisfies CompleteSkin<'RingGauge'>;

const watermarkInk = {
    neutral: 'text-foreground',
    primary: 'text-primary',
    accent: 'text-accent',
    cyan: 'text-chart-1',
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-destructive',
} satisfies Record<WatermarkTone, string>;

export const watermark = {
    root: ({ tone, faint }) =>
        `pointer-events-none absolute -right-2.5 -bottom-3.5 size-16 -rotate-8 sm:-right-3.5 sm:-bottom-5.5 sm:size-30 ${
            faint ? 'opacity-5' : 'opacity-7 sm:opacity-9'
        } ${watermarkInk[tone]}`,
} satisfies CompleteSkin<'Watermark'>;

export const watermarkCard = {
    root: 'relative overflow-hidden rounded-xl border border-border bg-card shadow-lg',
    header: {
        base: 'relative border-b border-border bg-muted px-5 py-3',
        variants: { actions: { true: 'flex items-center justify-between gap-3' } },
    },
    title: 'flex items-center font-header text-base font-semibold text-foreground',
    icon: 'mr-2 size-4 shrink-0 text-muted-foreground',
    actions: 'flex shrink-0 items-center gap-2',
    body: 'relative p-4 sm:p-5',
} satisfies CompleteSkin<'WatermarkCard'>;

export const statTile = {
    root: 'relative overflow-hidden rounded-xl border border-border bg-card px-5 py-4 shadow-lg',
    label: 'relative text-sm text-muted-foreground',
    value: ({ tone }) => `relative mt-1 text-3xl font-semibold tabular-nums ${watermarkInk[tone]}`,
    hint: 'relative mt-0.5 text-xs text-muted-foreground',
} satisfies CompleteSkin<'StatTile'>;

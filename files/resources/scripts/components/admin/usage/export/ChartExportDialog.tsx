import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { useSiteSettings } from '@/api/settings/queries';
import { Dialog } from '@/components/elements/dialog';
import Button from '@/components/elements/Button';
import Icon from '@/components/elements/Icon';
import Label from '@/components/elements/Label';
import Select from '@/components/ui/Select';
import Switch from '@/components/ui/Switch';
import { notifyServerError } from '@/plugins/notifications';
import { cn } from '@/lib/cn';
import { __ } from '@/i18n';
import { CHART_PRESET_IDS, chartPresets, type ChartPresetId } from './chartPresets';
import { buildChartSvg, chartFilename, type ChartExportShow } from './chartSvg';
import { pageFontStack, readThemeColors, saveBlob, svgDataUrl, svgToPng } from './download';
import { buildUsageChartSpec, metricTitle, type UsageChartMetric, type UsageChartSource } from './usageChartSpec';

type SizeId = 'wide' | 'hd' | 'square' | 'portrait';
type FormatId = 'png' | 'svg';

const SIZES = {
    wide: { width: 1200, height: 675 },
    hd: { width: 1920, height: 1080 },
    square: { width: 1080, height: 1080 },
    portrait: { width: 1080, height: 1350 },
} satisfies Record<SizeId, { width: number; height: number }>;

const sizeHint = (size: SizeId): string =>
    ({
        wide: __('Report, widescreen'),
        hd: __('Slides, Full HD'),
        square: __('Square'),
        portrait: __('Social, portrait'),
    })[size];

const presetName = (id: ChartPresetId): string =>
    ({
        glass: __('Glass dark'),
        slide: __('Slide light'),
        print: __('Print'),
        neon: __('Neon'),
        gradient: __('Gradient'),
    })[id];

const presetHint = (id: ChartPresetId): string =>
    ({
        glass: __('Matches the panel: frosted card on the theme glow.'),
        slide: __('White and clean, for slides and documents.'),
        print: __('Black hairlines on white; prints well in greyscale.'),
        neon: __('Dark graph paper with glowing lines.'),
        gradient: __('Bold gradient card that leads with one big number.'),
    })[id];

interface Settings {
    preset: ChartPresetId;
    size: SizeId;
    format: FormatId;
    show: ChartExportShow;
}

const STORAGE_KEY = 'usage:chart-export';

const DEFAULT_SETTINGS: Settings = {
    preset: 'glass',
    size: 'wide',
    format: 'png',
    show: { title: true, legend: true, summary: true, watermark: false },
};

/** The last choices, a per-browser convenience; anything unreadable falls back to the defaults. */
const loadSettings = (): Settings => {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Settings> | null;

        if (!saved) {
            return DEFAULT_SETTINGS;
        }

        return {
            preset: CHART_PRESET_IDS.includes(saved.preset as ChartPresetId)
                ? (saved.preset as ChartPresetId)
                : DEFAULT_SETTINGS.preset,
            size: saved.size && saved.size in SIZES ? saved.size : DEFAULT_SETTINGS.size,
            format: saved.format === 'svg' ? 'svg' : 'png',
            show: { ...DEFAULT_SETTINGS.show, ...saved.show },
        };
    } catch {
        return DEFAULT_SETTINGS;
    }
};

const saveSettings = (settings: Settings): void => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        // Private windows and blocked storage just forget the choice.
    }
};

/** A radio styled as a selectable tile; the native input keeps arrow keys and screen readers working. */
function Choice({
    name,
    checked,
    onSelect,
    className,
    children,
    describedBy,
}: {
    name: string;
    checked: boolean;
    onSelect: () => void;
    className?: string;
    children: ReactNode;
    describedBy?: string;
}) {
    return (
        <label className={cn('relative block min-w-0 cursor-pointer', className)}>
            <input
                type='radio'
                name={name}
                checked={checked}
                onChange={onSelect}
                aria-describedby={describedBy}
                className='peer sr-only'
            />
            <span
                className={cn(
                    'block h-full rounded-lg border px-2 py-1.5 text-center transition-colors',
                    'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary',
                    checked
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                )}
            >
                {children}
            </span>
        </label>
    );
}

const legendClass = 'mb-2 block text-sm font-medium text-foreground/80';

export interface ChartExportDialogProps {
    open: boolean;
    onClose: () => void;
    /** The chart the dialog opens on. */
    metric: UsageChartMetric;
    /** The charts on the page; the dialog can switch between them. */
    metrics: readonly UsageChartMetric[];
    source: UsageChartSource;
}

/** "Download chart": a style, size and format for one usage chart, with a live preview of the image. */
export default function ChartExportDialog({
    open,
    onClose,
    metric: initialMetric,
    metrics,
    source,
}: ChartExportDialogProps) {
    const uid = useId();
    const panelName = useSiteSettings()?.name || 'Pterodactyl';
    const [metric, setMetric] = useState(initialMetric);
    const [settings, setSettings] = useState(loadSettings);
    const [busy, setBusy] = useState(false);
    const [now, setNow] = useState(() => new Date());
    // The theme's colours and fonts, read each time the dialog opens.
    // Kept after closing, so the preview stays put while the dialog animates out.
    const [environment, setEnvironment] = useState<{ presets: ReturnType<typeof chartPresets>; font: string } | null>(
        null
    );

    useEffect(() => {
        if (open) {
            setMetric(initialMetric);
            setNow(new Date());
            setEnvironment({ presets: chartPresets(readThemeColors()), font: pageFontStack() });
        }
    }, [open, initialMetric]);

    const update = (patch: Partial<Settings>) =>
        setSettings((current) => {
            const next = { ...current, ...patch };

            saveSettings(next);

            return next;
        });
    const toggle = (key: keyof ChartExportShow) => (value: boolean) =>
        update({ show: { ...settings.show, [key]: value } });

    const { width, height } = SIZES[settings.size];
    const spec = useMemo(
        () => buildUsageChartSpec(metric, source, { panelName, now }),
        [metric, source, panelName, now]
    );
    const preview = useMemo(
        () =>
            environment
                ? buildChartSvg(spec, {
                      width,
                      height,
                      preset: environment.presets[settings.preset],
                      show: settings.show,
                      fontFamily: environment.font,
                      idPrefix: 'preview',
                  })
                : '',
        [environment, spec, width, height, settings.preset, settings.show]
    );
    const thumbnails = useMemo(
        () =>
            environment
                ? CHART_PRESET_IDS.map((id) =>
                      svgDataUrl(
                          buildChartSvg(spec, {
                              width: 1200,
                              height: 675,
                              preset: environment.presets[id],
                              show: { title: true, legend: true, summary: true, watermark: false },
                              fontFamily: environment.font,
                              idPrefix: `thumb-${id}`,
                          })
                      )
                  )
                : [],
        [environment, spec]
    );

    const subject = source.subject;
    const filename = chartFilename({
        metric,
        subject: subject.kind === 'all' ? subject : { kind: subject.kind, id: subject.id },
        from: source.range.from,
        to: source.range.to,
        extension: settings.format,
    });

    const download = async () => {
        if (!environment) {
            return;
        }

        setBusy(true);

        try {
            // The footer's time is when the file was made, not when the dialog opened.
            const svg = buildChartSvg(buildUsageChartSpec(metric, source, { panelName }), {
                width,
                height,
                preset: environment.presets[settings.preset],
                show: settings.show,
                fontFamily: environment.font,
                idPrefix: 'chart',
            });
            const blob =
                settings.format === 'svg'
                    ? new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${svg}`], { type: 'image/svg+xml' })
                    : await svgToPng(svg, width, height, 2);

            saveBlob(blob, filename);
            onClose();
        } catch {
            notifyServerError(__('Unable to create the chart image.'));
        } finally {
            setBusy(false);
        }
    };

    const metricId = `${uid}-metric`;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={__('Download chart')}
            description={__('Pick a style for the image; the preview shows exactly what will be saved.')}
            className='max-w-5xl'
        >
            <div className='grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]'>
                <div className='min-w-0'>
                    <figure className='min-w-0'>
                        <div className='flex items-center justify-center rounded-xl bg-muted/60 p-2 ring-1 ring-border sm:p-3'>
                            {preview && (
                                <img
                                    src={svgDataUrl(preview)}
                                    width={width}
                                    height={height}
                                    alt={__('Preview: {{title}}, {{style}}', {
                                        title: spec.title,
                                        style: presetName(settings.preset),
                                    })}
                                    className='block h-auto max-h-[min(58vh,32rem)] w-auto max-w-full rounded-md shadow-lg'
                                />
                            )}
                        </div>
                        <figcaption className='mt-2 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground'>
                            <span className='min-w-0 truncate font-mono' title={filename}>
                                {filename}
                            </span>
                            <span className='shrink-0 tabular-nums'>
                                {settings.format === 'png'
                                    ? __('{{width}} × {{height}} px (2×)', { width: width * 2, height: height * 2 })
                                    : __('{{width}} × {{height}} vector', { width, height })}
                            </span>
                        </figcaption>
                    </figure>
                    <fieldset className='mt-5 min-w-0'>
                        <legend className={legendClass}>{__('Style')}</legend>
                        <div className='grid grid-cols-3 gap-2 sm:grid-cols-5'>
                            {CHART_PRESET_IDS.map((id, index) => (
                                <Choice
                                    key={id}
                                    name={`${uid}-style`}
                                    checked={settings.preset === id}
                                    onSelect={() => update({ preset: id })}
                                    describedBy={`${uid}-style-hint`}
                                >
                                    <img
                                        src={thumbnails[index]}
                                        alt=''
                                        width={120}
                                        height={68}
                                        className='mx-auto block aspect-video w-full rounded-sm object-cover'
                                    />
                                    <span className='mt-1.5 block truncate text-xs leading-tight'>
                                        {presetName(id)}
                                    </span>
                                </Choice>
                            ))}
                        </div>
                        <p id={`${uid}-style-hint`} className='mt-2 text-xs text-muted-foreground'>
                            {presetHint(settings.preset)}
                        </p>
                    </fieldset>
                </div>

                <div className='min-w-0 space-y-5'>
                    {metrics.length > 1 && (
                        <div>
                            <Label htmlFor={metricId}>{__('Chart')}</Label>
                            <Select
                                id={metricId}
                                value={metric}
                                onChange={(value) => setMetric(value as UsageChartMetric)}
                                options={metrics.map((value) => ({
                                    value,
                                    label: metricTitle(value),
                                }))}
                            />
                        </div>
                    )}

                    <fieldset className='min-w-0'>
                        <legend className={legendClass}>{__('Image size')}</legend>
                        <div className='grid grid-cols-2 gap-1.5'>
                            {(Object.keys(SIZES) as SizeId[]).map((size) => (
                                <Choice
                                    key={size}
                                    name={`${uid}-size`}
                                    checked={settings.size === size}
                                    onSelect={() => update({ size })}
                                >
                                    <span className='block text-xs font-medium tabular-nums'>
                                        {SIZES[size].width}×{SIZES[size].height}
                                    </span>
                                    <span className='block truncate text-xs opacity-80'>{sizeHint(size)}</span>
                                </Choice>
                            ))}
                        </div>
                    </fieldset>

                    <fieldset className='min-w-0'>
                        <legend className={legendClass}>{__('Format')}</legend>
                        <div className='grid grid-cols-2 gap-1.5'>
                            <Choice
                                name={`${uid}-format`}
                                checked={settings.format === 'png'}
                                onSelect={() => update({ format: 'png' })}
                            >
                                <span className='block text-xs font-medium'>PNG</span>
                                <span className='block truncate text-xs opacity-80'>{__('2× pixels')}</span>
                            </Choice>
                            <Choice
                                name={`${uid}-format`}
                                checked={settings.format === 'svg'}
                                onSelect={() => update({ format: 'svg' })}
                            >
                                <span className='block text-xs font-medium'>SVG</span>
                                <span className='block truncate text-xs opacity-80'>{__('Vector, editable')}</span>
                            </Choice>
                        </div>
                    </fieldset>

                    <fieldset className='min-w-0'>
                        <legend className={legendClass}>{__('Show')}</legend>
                        <div className='grid grid-cols-2 gap-x-3 gap-y-2'>
                            <Switch checked={settings.show.title} onChange={toggle('title')} label={__('Title')} />
                            <Switch checked={settings.show.legend} onChange={toggle('legend')} label={__('Legend')} />
                            <Switch
                                checked={settings.show.summary}
                                onChange={toggle('summary')}
                                label={__('Summary')}
                            />
                            <Switch
                                checked={settings.show.watermark}
                                onChange={toggle('watermark')}
                                label={__('Watermark')}
                            />
                        </div>
                    </fieldset>
                </div>
            </div>

            <Dialog.Footer>
                <Button type='button' isSecondary onClick={onClose} disabled={busy}>
                    {__('Cancel')}
                </Button>
                <Button type='button' onClick={download} isLoading={busy} disabled={!environment}>
                    <Icon icon={Download} className='mr-1.5 h-4 w-4' />
                    {settings.format === 'png' ? __('Download PNG') : __('Download SVG')}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}

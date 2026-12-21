// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { CHART_PRESET_IDS, chartPresets } from './chartPresets';
import {
    buildChartSvg,
    chartFilename,
    escapeXml,
    fitText,
    monotonePath,
    niceScale,
    niceStep,
    paint,
    segments,
    slug,
    textWidth,
    timeTicks,
    valueExtent,
    type ChartExportSpec,
} from './chartSvg';

const presets = chartPresets();
const show = { title: true, legend: true, summary: true, watermark: true };

const days = (count: number, start = '2026-12-01'): string[] => {
    const first = Date.parse(`${start}T00:00:00Z`);

    return Array.from(
        { length: count },
        (_value, index) => `${new Date(first + index * 86_400_000).toISOString().slice(0, 10)}T00:00:00+08:00`
    );
};

const spec = (overrides: Partial<ChartExportSpec> = {}): ChartExportSpec => ({
    title: '處理器使用率',
    subject: '全部節點與伺服器',
    rangeText: '本月 · 2026-12-01 – 2026-12-21 · 每日',
    periods: days(21),
    granularity: 'day',
    locale: 'zh-TW',
    series: [
        { label: '平均', values: Array.from({ length: 21 }, (_v, i) => 20 + i) },
        { label: '峰值', values: Array.from({ length: 21 }, (_v, i) => 40 + i * 2) },
    ],
    format: (value) => `${value}%`,
    highlight: { series: 1, label: '峰值' },
    summary: [
        { label: '平均', value: '30%' },
        { label: '峰值', value: '80%' },
    ],
    footerLeft: 'Pterodactyl · 用量統計',
    footerRight: '產生於 2026-12-21 14:05',
    watermark: 'Pterodactyl',
    emptyText: '此範圍沒有用量紀錄。',
    ...overrides,
});

const build = (overrides: Partial<ChartExportSpec> = {}, preset = presets.glass) =>
    buildChartSvg(spec(overrides), { width: 1200, height: 675, preset, show });

/** Parses the SVG as XML; DOMParser reports malformed markup as a parsererror document. */
const parse = (svg: string): Document => new DOMParser().parseFromString(svg, 'image/svg+xml');

describe('scales', () => {
    it('picks 1, 2, 2.5 or 5 times a power of ten', () => {
        expect(niceStep(100, 4)).toBe(25);
        expect(niceStep(87, 4)).toBe(25);
        expect(niceStep(7, 4)).toBe(2);
        expect(niceStep(0.3, 4)).toBe(0.1);
        expect(niceStep(0, 4)).toBe(1);
    });

    it('starts at zero with headroom over the peak', () => {
        const scale = niceScale([12, 87.3]);

        expect(scale.min).toBe(0);
        expect(scale.max).toBeGreaterThan(87.3);
        expect(scale.ticks[0]).toBe(0);
        expect(scale.ticks).toEqual([0, 25, 50, 75, 100]);
    });

    it('steps a byte axis in powers of 1024', () => {
        const gib = 1024 ** 3;
        const scale = niceScale([0, 3.4 * gib], { axis: 'bytes' });

        for (const tick of scale.ticks) {
            expect((tick / gib) % 1).toBe(0);
        }

        expect(scale.max).toBeGreaterThanOrEqual(3.4 * gib);
    });

    it('lets a temperature axis start near its lowest reading', () => {
        const scale = niceScale([41.2, 83.5], { zero: false });

        expect(scale.min).toBeGreaterThan(0);
        expect(scale.min).toBeLessThanOrEqual(41.2);
        expect(scale.max).toBeGreaterThanOrEqual(83.5);
    });

    it('gives a flat line and no data a usable axis', () => {
        expect(niceScale([0, 0]).ticks.length).toBeGreaterThan(1);
        expect(niceScale(null).max).toBeGreaterThan(0);
        expect(niceScale([50, 50], { zero: false }).min).toBeLessThan(50);
    });

    it('ignores nulls, undefined and non-finite values in the extent', () => {
        expect(valueExtent([{ values: [null, 3, undefined, Number.NaN, 9, Infinity] }])).toEqual([3, 9]);
        expect(valueExtent([{ values: [null, undefined] }])).toBeNull();
    });
});

describe('time ticks', () => {
    it('labels a day of hours every few hours', () => {
        const hours = Array.from({ length: 24 }, (_v, h) => `2026-12-21T${String(h).padStart(2, '0')}:00:00+08:00`);
        const ticks = timeTicks(hours, 'hour', 'en', 8);

        expect(ticks.map((tick) => tick.label)).toEqual([
            '00:00',
            '03:00',
            '06:00',
            '09:00',
            '12:00',
            '15:00',
            '18:00',
            '21:00',
        ]);
        expect(timeTicks(hours, 'hour', 'en', 6).map((tick) => tick.label)).toEqual([
            '00:00',
            '04:00',
            '08:00',
            '12:00',
            '16:00',
            '20:00',
        ]);
    });

    it('labels a month of days on fixed days of the month', () => {
        const ticks = timeTicks(days(31), 'day', 'en', 6);

        expect(ticks.map((tick) => tick.label)).toEqual(['12/01', '12/08', '12/15', '12/22']);
    });

    it('labels a year by month, with the year at January', () => {
        const ticks = timeTicks(days(365, '2026-01-01'), 'day', 'en', 12);

        expect(ticks[0]?.label).toBe('2026');
        expect(ticks[1]?.label).toBe('Feb');
        expect(ticks).toHaveLength(12);
    });

    it('labels a range starting mid-month at the next month starts', () => {
        expect(timeTicks(days(70, '2026-03-20'), 'day', 'zh-TW', 8).map((tick) => tick.label)).toEqual(['4月', '5月']);
    });
});

describe('paths', () => {
    it('breaks lines at gaps', () => {
        const runs = segments(
            [1, 2, null, 4, undefined, 6, 7],
            (i) => i,
            (v) => v
        );

        expect(runs).toEqual([
            [
                [0, 1],
                [1, 2],
            ],
            [[3, 4]],
            [
                [5, 6],
                [6, 7],
            ],
        ]);
    });

    it('draws a monotone curve that never overshoots', () => {
        const d = monotonePath([
            [0, 10],
            [10, 0],
            [20, 0],
            [30, 10],
        ]);

        expect(d.startsWith('M0,10C')).toBe(true);
        // Every control point of a monotone curve stays within the data's y range.
        const ys = [...d.matchAll(/-?\d+(?:\.\d+)?,(-?\d+(?:\.\d+)?)/g)].map((match) => Number(match[1]));

        expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...ys)).toBeLessThanOrEqual(10);
    });

    it('handles single points', () => {
        expect(monotonePath([])).toBe('');
        expect(monotonePath([[5, 5]])).toBe('M5,5');
    });
});

describe('text', () => {
    it('escapes markup and keeps CJK', () => {
        expect(escapeXml('<處理器 & "記憶體">\u0007')).toBe('&lt;處理器 &amp; &quot;記憶體&quot;&gt;');
    });

    it('measures CJK wider than Latin and cuts with an ellipsis', () => {
        expect(textWidth('處理器', 10)).toBe(30);
        expect(textWidth('cpu', 10)).toBeLessThan(textWidth('處理器', 10));
        const cut = fitText('非常非常長的伺服器名稱與說明', 20, 120);

        expect(cut.endsWith('…')).toBe(true);
        expect(textWidth(cut, 20)).toBeLessThanOrEqual(120);
    });

    it('splits eight-digit hex into a colour and an opacity', () => {
        expect(paint('fill', '#ffffff80')).toBe('fill="#ffffff" fill-opacity="0.502"');
        expect(paint('stroke', '#123456')).toBe('stroke="#123456"');
    });
});

describe('buildChartSvg', () => {
    it('builds well-formed SVG in every preset and size', () => {
        for (const id of CHART_PRESET_IDS) {
            for (const [width, height] of [
                [1200, 675],
                [1920, 1080],
                [1080, 1080],
            ] as const) {
                const svg = buildChartSvg(spec(), { width, height, preset: presets[id], show });
                const doc = parse(svg);

                expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
                expect(doc.documentElement.getAttribute('viewBox')).toBe(`0 0 ${width} ${height}`);
            }
        }
    });

    it('escapes a CJK title with markup in it', () => {
        const svg = build({ title: '處理器 <script>alert(1)</script> & 記憶體', subject: '節點 · "Mock" 節點' });
        const doc = parse(svg);

        expect(svg).not.toContain('<script>');
        expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
        expect(doc.querySelector('title')?.textContent).toContain('處理器 <script>alert(1)</script> & 記憶體');
        expect([...doc.querySelectorAll('text')].some((node) => node.textContent?.includes('處理器 <script>'))).toBe(
            true
        );
    });

    it('shows the empty message and no lines without data', () => {
        const svg = build({
            series: [
                { label: '平均', values: Array(21).fill(null) },
                { label: '峰值', values: [] },
            ],
        });
        const doc = parse(svg);

        expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
        expect(svg).toContain('此範圍沒有用量紀錄。');
        expect(svg).not.toContain('NaN');
        expect(doc.querySelectorAll('g[clip-path] path')).toHaveLength(0);
    });

    it('survives no periods at all', () => {
        const svg = build({ periods: [], series: [{ label: '平均', values: [] }] });

        expect(parse(svg).getElementsByTagName('parsererror')).toHaveLength(0);
        expect(svg).not.toContain('NaN');
    });

    it('draws an isolated reading as a dot and never writes NaN', () => {
        const values = Array<number | null>(21).fill(null);

        values[10] = 50;
        const svg = build({ series: [{ label: '平均', values }] });

        expect(svg).not.toContain('NaN');
        expect(parse(svg).querySelectorAll('g[clip-path] circle')).toHaveLength(1);
    });

    it('labels the highlighted peak', () => {
        expect(build()).toContain('峰值 80%');
    });

    it('leaves out what is switched off', () => {
        const svg = buildChartSvg(spec(), {
            width: 1200,
            height: 675,
            preset: presets.slide,
            show: { title: false, legend: false, summary: false, watermark: false },
        });

        expect(svg).not.toContain('>處理器使用率<');
        expect(svg).not.toContain('>30%<');
        expect(svg).not.toContain('>Pterodactyl<');
        // The title is still the image's accessible name.
        expect(parse(svg).querySelector('title')?.textContent).toContain('處理器使用率');
    });

    it('prefixes ids so several charts can share a page', () => {
        const svg = buildChartSvg(spec(), { width: 1200, height: 675, preset: presets.neon, show, idPrefix: 'a b"c' });

        expect(svg).toContain('id="abc-plot"');
        expect(svg).toContain('url(#abc-glow)');
    });

    it('uses the theme colours in the glass look', () => {
        const svg = buildChartSvg(spec(), {
            width: 1200,
            height: 675,
            preset: chartPresets({ primary: '#ff0000', accent: '#00ff00', chart1: '#123456', chart2: '#654321' }).glass,
            show,
        });

        expect(svg).toContain('#123456');
        expect(svg).toContain('#654321');
        expect(svg).toContain('stop-color="#ff0000"');
    });
});

describe('tall layout', () => {
    const SIZES = [
        [1080, 1350],
        [1080, 1080],
    ] as const;
    const crowded = spec({
        subject: '伺服器：超級無敵長的麥塊生存伺服器名稱第二季重製版',
        title: '處理器使用率與一個很長很長很長很長的標題',
        summary: [
            { label: '平均', value: '1209.5%' },
            { label: '峰值', value: '2793.5%' },
            { label: '本範圍內的最新平均值', value: '1.95 TiB' },
            { label: '峰值時間', value: '2026-12-19' },
        ],
    });
    const SUMMARY_VALUES = ['1209.5%', '2793.5%', '1.95 TiB', '2026-12-19'];

    const texts = (doc: Document) =>
        [...doc.querySelectorAll('text')].map((node) => {
            const size = Number(node.getAttribute('font-size'));
            const width = textWidth(node.textContent ?? '', size, Number(node.getAttribute('font-weight') ?? 400));
            const x = Number(node.getAttribute('x'));
            const anchor = node.getAttribute('text-anchor') ?? 'start';
            const left = { start: x, middle: x - width / 2, end: x - width }[anchor] ?? x;

            return {
                content: node.textContent ?? '',
                size,
                left,
                right: left + width,
                y: Number(node.getAttribute('y')),
            };
        });

    /** The plot's clip rectangle: the plot box plus a little headroom. */
    const plotBox = (doc: Document) => {
        const rect = doc.querySelector('clipPath rect')!;

        return {
            x: Number(rect.getAttribute('x')),
            y: Number(rect.getAttribute('y')),
            w: Number(rect.getAttribute('width')),
            h: Number(rect.getAttribute('height')),
        };
    };

    it('keeps every label inside the card in every preset', () => {
        for (const id of CHART_PRESET_IDS) {
            for (const [width, height] of SIZES) {
                const doc = parse(buildChartSvg(crowded, { width, height, preset: presets[id], show }));

                expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);

                for (const label of texts(doc)) {
                    expect(label.left, `${id} ${width}×${height} ${label.content}`).toBeGreaterThanOrEqual(0);
                    expect(label.right, `${id} ${width}×${height} ${label.content}`).toBeLessThanOrEqual(width);
                    expect(label.y - label.size, `${id} ${width}×${height} ${label.content}`).toBeGreaterThan(0);
                    expect(label.y, `${id} ${width}×${height} ${label.content}`).toBeLessThan(height);
                }

                for (const rect of doc.querySelectorAll('rect[rx]')) {
                    const x = Number(rect.getAttribute('x'));
                    const y = Number(rect.getAttribute('y'));

                    expect(x).toBeGreaterThanOrEqual(0);
                    expect(y).toBeGreaterThanOrEqual(0);
                    expect(x + Number(rect.getAttribute('width'))).toBeLessThanOrEqual(width);
                    expect(y + Number(rect.getAttribute('height'))).toBeLessThanOrEqual(height);
                }
            }
        }
    });

    it('lays the summary out as a two-by-two grid above a chart no taller than three quarters of its width', () => {
        for (const id of ['glass', 'slide', 'print', 'neon'] as const) {
            for (const [width, height] of SIZES) {
                const doc = parse(buildChartSvg(crowded, { width, height, preset: presets[id], show }));
                const values = texts(doc).filter((label) => SUMMARY_VALUES.includes(label.content));
                const plot = plotBox(doc);

                expect(values).toHaveLength(4);
                expect(new Set(values.map((label) => label.left)).size).toBe(2);
                expect(new Set(values.map((label) => label.y)).size).toBe(2);
                // Larger than the landscape summary (26 at 1200 wide).
                expect(Math.min(...values.map((label) => label.size))).toBeGreaterThan(36);
                expect(Math.max(...values.map((label) => label.y))).toBeLessThan(plot.y);
                expect(plot.h / plot.w).toBeLessThanOrEqual(0.75);
                // The chart still gets a real share of the card.
                expect(plot.h).toBeGreaterThan(height * 0.25);
            }
        }
    });

    it('leads the hero layout with a large figure over a row of the other stats', () => {
        for (const [width, height] of SIZES) {
            const doc = parse(buildChartSvg(crowded, { width, height, preset: presets.gradient, show }));
            const labels = texts(doc);
            const hero = labels.find((label) => label.content === '1209.5%')!;
            const rest = labels.filter((label) => SUMMARY_VALUES.slice(1).includes(label.content));
            const plot = plotBox(doc);

            expect(hero.size).toBeGreaterThan(100);
            expect(rest).toHaveLength(3);
            expect(new Set(rest.map((label) => label.y)).size).toBe(1);
            expect(rest[0]!.y).toBeGreaterThan(hero.y);
            expect(rest[0]!.y).toBeLessThan(plot.y);
            expect(plot.h / plot.w).toBeLessThanOrEqual(0.75);
        }
    });

    it('centres a lone chart when the title and summary are off', () => {
        const doc = parse(
            buildChartSvg(spec(), {
                width: 1080,
                height: 1350,
                preset: presets.slide,
                show: { title: false, legend: false, summary: false, watermark: false },
            })
        );
        const plot = plotBox(doc);

        expect(plot.h / plot.w).toBeLessThanOrEqual(0.75);
        expect(plot.y).toBeGreaterThan(200);
    });

    it('keeps the landscape layout: one summary row below the plot', () => {
        for (const [width, height] of [
            [1200, 675],
            [1920, 1080],
        ] as const) {
            const doc = parse(buildChartSvg(crowded, { width, height, preset: presets.slide, show }));
            const values = texts(doc).filter((label) => SUMMARY_VALUES.includes(label.content));
            const u = width / 1200;

            expect(new Set(values.map((label) => label.y)).size).toBe(1);
            expect(values[0]!.size).toBe(26 * u);
            expect(values[0]!.y).toBeGreaterThan(plotBox(doc).y + plotBox(doc).h);
        }
    });
});

describe('chartFilename', () => {
    it('names the metric, subject and range', () => {
        expect(
            chartFilename({
                metric: 'cpu',
                subject: { kind: 'node', id: 3 },
                from: '2026-12-01',
                to: '2026-12-21',
                extension: 'png',
            })
        ).toBe('usage-cpu-node-3-2026-12-01_2026-12-21.png');
        expect(
            chartFilename({
                metric: 'network',
                subject: { kind: 'all' },
                from: '2026-01-01',
                to: '2026-12-21',
                extension: 'svg',
            })
        ).toBe('usage-network-all-2026-01-01_2026-12-21.svg');
    });

    it('never lets odd input into the name', () => {
        expect(
            chartFilename({
                metric: '../處理器',
                subject: { kind: 'server', id: 12 },
                from: '../../etc',
                to: '2026-12-21',
                extension: 'png',
            })
        ).toBe('usage-chart-server-12-etc_2026-12-21.png');
        expect(slug('Mock Node 8C', 'x')).toBe('mock-node-8c');
        expect(slug('節點', 'node')).toBe('node');
    });
});

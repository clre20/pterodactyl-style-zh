/** Browser side of a chart download: the page's colours and fonts, rasterising, and saving the file. */
import { DEFAULT_THEME_COLORS, type ThemeColors } from './chartPresets';
import { DEFAULT_FONT_STACK } from './chartSvg';

/** A CSS colour (any syntax the browser knows, oklch included) as #rrggbb, or null. */
const toHex = (color: string, context: CanvasRenderingContext2D): string | null => {
    if (!color.trim()) {
        return null;
    }

    // The canvas resolves the colour; reading the pixel back turns any syntax into sRGB.
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = 'black';
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);

    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;

    if (a < 250) {
        return null;
    }

    return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
};

/** The accent and chart colours the page is drawn in right now, so the glass look follows the theme. */
export function readThemeColors(): ThemeColors {
    try {
        const canvas = document.createElement('canvas');

        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d', { willReadFrequently: true });

        if (!context) {
            return DEFAULT_THEME_COLORS;
        }

        const style = getComputedStyle(document.documentElement);
        const read = (name: string, fallback: string) => toHex(style.getPropertyValue(name), context) ?? fallback;

        return {
            primary: read('--primary', DEFAULT_THEME_COLORS.primary),
            accent: read('--accent', DEFAULT_THEME_COLORS.accent),
            chart1: read('--chart-1', DEFAULT_THEME_COLORS.chart1),
            chart2: read('--chart-2', DEFAULT_THEME_COLORS.chart2),
        };
    } catch {
        return DEFAULT_THEME_COLORS;
    }
}

/** The page's font stack, followed by local fonts with CJK glyphs for when its web fonts are not installed. */
export function pageFontStack(): string {
    try {
        const family = getComputedStyle(document.body).fontFamily.trim();

        return family ? `${family}, ${DEFAULT_FONT_STACK}` : DEFAULT_FONT_STACK;
    } catch {
        return DEFAULT_FONT_STACK;
    }
}

export const svgDataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Draws the SVG onto a canvas at `ratio` times its size and encodes it as PNG. */
export async function svgToPng(svg: string, width: number, height: number, ratio = 2): Promise<Blob> {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));

    try {
        const image = new Image();

        image.decoding = 'async';
        image.src = url;
        await image.decode();

        const canvas = document.createElement('canvas');

        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const context = canvas.getContext('2d');

        if (!context) {
            throw new Error('Canvas is not available.');
        }

        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        return await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed.'))), 'image/png')
        );
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** Saves a blob under a filename through a temporary link. */
export function saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Some browsers read the blob after the click returns.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

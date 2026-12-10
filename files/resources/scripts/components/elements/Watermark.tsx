import type { LucideIcon } from 'lucide-react';
import { replaceable, useSkin } from '@/themes/skins';

/** The colour of a watermark, and of a StatTile's value. */
export type WatermarkTone = 'neutral' | 'primary' | 'accent' | 'cyan' | 'success' | 'warning' | 'danger';

export interface WatermarkProps {
    icon: LucideIcon;
    tone?: WatermarkTone;
    /** Fainter still, for a card whose content (a chart, figures) sits behind the mark. */
    faint?: boolean;
    className?: string;
}

/**
 * A large faint icon tucked into the bottom-right corner of a card. The card must be
 * `relative overflow-hidden`, and its content `relative` so it paints above the mark.
 *
 * @example
 * <div className='relative overflow-hidden rounded-xl border border-border bg-card p-4'>
 *     <Watermark icon={Server} tone='primary' />
 *     <p className='relative'>…</p>
 * </div>
 */
function CoreWatermark({ icon: Glyph, tone = 'neutral', faint = false, className }: WatermarkProps) {
    const ui = useSkin('Watermark', { tone, faint });

    return <Glyph aria-hidden focusable={false} {...ui('root', className)} />;
}

const Watermark = replaceable('Watermark', CoreWatermark);

export default Watermark;

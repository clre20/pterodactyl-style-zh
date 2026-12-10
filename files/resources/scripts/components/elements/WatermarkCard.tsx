import type React from 'react';
import type { LucideIcon } from 'lucide-react';
import Watermark, { type WatermarkTone } from '@/components/elements/Watermark';
import { isString } from '@/lib/objects';
import { replaceable, useSkin } from '@/themes/skins';

export interface WatermarkCardProps {
    /** A string renders in a header bar above a separator; any other node replaces the heading. */
    title?: React.ReactNode;
    /** Shown before a string title. */
    icon?: LucideIcon;
    /** Controls placed at the end of the header. */
    actions?: React.ReactNode;
    /** The large faint icon in the bottom-right corner. */
    watermark?: LucideIcon;
    watermarkTone?: WatermarkTone;
    /** A fainter mark, for a card whose content (a chart, figures) sits behind it. */
    faint?: boolean;
    className?: string;
    /** Classes for the body, such as to change its padding. */
    bodyClassName?: string;
    children?: React.ReactNode;
}

/**
 * A card with a large faint icon in its corner and an optional header bar, as on the old stat,
 * gauge and "Information" cards.
 *
 * @example
 * <WatermarkCard title={__('Information')} icon={Info} watermark={Server} watermarkTone='primary'>
 *     …
 * </WatermarkCard>
 */
function CoreWatermarkCard({
    title,
    icon: TitleIcon,
    actions,
    watermark,
    watermarkTone = 'neutral',
    faint = false,
    className,
    bodyClassName,
    children,
}: WatermarkCardProps) {
    const titled = !!title || !!actions;
    const ui = useSkin('WatermarkCard', { titled, actions: !!actions });

    return (
        <div {...ui('root', className)}>
            {watermark && <Watermark icon={watermark} tone={watermarkTone} faint={faint} />}
            {titled && (
                <div {...ui('header')}>
                    {isString(title) ? (
                        <h2 {...ui('title')}>
                            {TitleIcon && <TitleIcon aria-hidden {...ui('icon')} />}
                            {title}
                        </h2>
                    ) : (
                        title
                    )}
                    {!!actions && <div {...ui('actions')}>{actions}</div>}
                </div>
            )}
            <div {...ui('body', bodyClassName)}>{children}</div>
        </div>
    );
}

const WatermarkCard = replaceable('WatermarkCard', CoreWatermarkCard);

export default WatermarkCard;

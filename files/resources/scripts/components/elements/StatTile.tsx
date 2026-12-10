import type React from 'react';
import type { LucideIcon } from 'lucide-react';
import CountUp from '@/components/elements/CountUp';
import Watermark, { type WatermarkTone } from '@/components/elements/Watermark';
import { replaceable, useSkin } from '@/themes/skins';

/** The colour of the value and the watermark; `neutral` keeps the value in the text colour. */
export type StatTileTone = WatermarkTone;

export interface StatTileProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> {
    /** What the number counts, such as "Servers"; small, at the top left. */
    label: React.ReactNode;
    /** The big number. */
    value: React.ReactNode;
    /** A small line below the value, such as "of 12". */
    hint?: React.ReactNode;
    /** The large faint icon in the bottom-right corner. */
    icon?: LucideIcon;
    tone?: StatTileTone;
}

/**
 * A count with a small label and a large faint icon, as on the dashboard and admin overview.
 *
 * @example
 * <StatTile label={__('Running')} value={3} icon={CircleCheck} tone='success' />
 * <StatTile label={__('Servers')} value={12} icon={Server} />
 */
function CoreStatTile({ label, value, hint, icon, tone = 'neutral', className, ...props }: StatTileProps) {
    const ui = useSkin('StatTile', { tone });

    return (
        <div {...ui('root', className)} {...props}>
            {icon && <Watermark icon={icon} tone={tone} />}
            <p {...ui('label')}>{label}</p>
            <p {...ui('value')}>
                <CountUp value={value} />
            </p>
            {hint !== undefined && <p {...ui('hint')}>{hint}</p>}
        </div>
    );
}

const StatTile = replaceable('StatTile', CoreStatTile);

export default StatTile;

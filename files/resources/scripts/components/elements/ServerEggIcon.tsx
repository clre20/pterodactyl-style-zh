import type React from 'react';
import { cn } from '@/lib/cn';
import serverIcon, { type EggIcon, type ServerIconSource } from '@/lib/serverIcon';

/** A Font Awesome Free glyph drawn with the bundled webfont. */
export function FaGlyph({ icon, className }: { icon: Pick<EggIcon, 'glyph' | 'style'>; className?: string }) {
    return (
        <i className={cn('fa-glyph', className)} data-style={icon.style} aria-hidden>
            {icon.glyph}
        </i>
    );
}

export interface ServerEggIconProps {
    server: ServerIconSource;
    /** Draw a tinted tile behind the icon; otherwise only the coloured icon. */
    tile?: boolean;
    className?: string;
}

/** The icon of a server: the one an admin chose for its egg, or one picked from the egg's content. */
export default function ServerEggIcon({ server, tile = false, className }: ServerEggIconProps) {
    const { kind, icon: Fallback, glyph, color } = serverIcon(server);
    const style = color ? ({ '--server-icon-custom': color } as React.CSSProperties) : undefined;

    return (
        <span
            data-ui='server-icon'
            data-part={tile ? 'tile' : undefined}
            data-kind={kind}
            data-custom-color={color ? '' : undefined}
            className={cn('inline-flex shrink-0 items-center justify-center', tile && 'rounded-md', className)}
            style={style}
        >
            {glyph ? (
                <FaGlyph icon={{ glyph: glyph.char, style: glyph.style }} />
            ) : (
                <Fallback size='1em' className='inline-block' aria-hidden />
            )}
        </span>
    );
}

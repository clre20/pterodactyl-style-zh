import React, { useState } from 'react';

export interface CollapseProps {
    open: boolean;
    className?: string;
    children: React.ReactNode;
}

/**
 * Grows to its content's height when opened and shrinks away when closed (the motion lives in
 * assets/motion-state.css under `data-motion='collapse'`). The contents mount on the first open and
 * unmount once the collapse has finished, so a closed section costs nothing.
 */
export default function Collapse({ open, className, children }: CollapseProps) {
    const [rendered, setRendered] = useState(open);

    if (open && !rendered) {
        setRendered(true);
    }

    return (
        <div
            data-motion='collapse'
            data-open={open ? '' : undefined}
            inert={!open}
            className={className}
            onTransitionEnd={(event) => {
                if (!open && event.target === event.currentTarget && event.propertyName === 'grid-template-rows') {
                    setRendered(false);
                }
            }}
        >
            <div data-part='inner'>{rendered && children}</div>
        </div>
    );
}

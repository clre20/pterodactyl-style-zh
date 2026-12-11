import { cn } from '@/lib/cn';

interface Props {
    active: boolean;
    onClick: () => void;
    children: string;
}

export default function SettingsTabButton({ active, onClick, children }: Props) {
    return (
        <button
            type='button'
            onClick={onClick}
            data-active={active || undefined}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-sm transition-colors duration-150',
                active
                    ? 'bg-linear-135 from-primary/55 to-accent/35 text-foreground'
                    : 'text-muted-foreground hover:bg-popover hover:text-foreground'
            )}
        >
            {children}
        </button>
    );
}

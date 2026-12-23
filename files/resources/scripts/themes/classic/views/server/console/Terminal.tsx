import type { KeyboardEvent } from 'react';
import { ChevronsDown, ChevronsRight } from 'lucide-react';
import { __, Button, cn, ConsoleFilteredOutput, ConsoleQuickCommands, ConsoleToolbar, SpinnerOverlay } from '@/sdk';
import type { ServerConsoleCommand, ViewProps } from '@/sdk/theme';

const commandInputClass = [
    'peer h-9 w-full rounded-md border border-border bg-background/40 pr-3 pl-9 font-mono text-sm text-foreground',
    'transition-colors duration-100 outline-hidden focus:border-accent focus:ring-0 focus-visible:outline-hidden',
    'disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');

const commandIconClass =
    'pointer-events-none absolute inset-y-0 left-0 z-10 flex select-none items-center px-3 text-muted-foreground transition-colors duration-100 peer-focus:text-accent';

function onCommandKey(command: ServerConsoleCommand, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowUp') {
        // Keeps the cursor at the end of the recalled command.
        event.preventDefault();
        command.previous();
    }

    if (event.key === 'ArrowDown') {
        command.next();
    }

    if (event.key === 'Enter') {
        command.submit();
    }
}

/**
 * One framed console: output tabs and tools on top, the terminal (or the filtered lines over it), and
 * the quick commands beside the command line at the bottom.
 */
export default function Terminal({ model, className }: ViewProps<'server.terminal'>) {
    const { command } = model;

    return (
        <div
            className={cn(
                'relative flex w-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-terminal shadow-lg',
                className
            )}
        >
            <SpinnerOverlay visible={model.loading} size='large' />
            <ConsoleToolbar command={command} />
            {model.failed && (
                <div
                    role='alert'
                    className='absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-terminal p-4 text-center text-sm text-foreground'
                >
                    <p>{__('The console could not be loaded.')}</p>
                    <Button.Text size='small' onClick={model.retry}>
                        {__('Try again')}
                    </Button.Text>
                </div>
            )}
            <div className='relative min-h-[16rem] flex-1 overflow-hidden bg-terminal px-2 pt-2 pb-0 font-mono text-sm caret-transparent'>
                <model.Terminal />
                <ConsoleFilteredOutput />
                {model.scrolledUp && (
                    <button
                        type='button'
                        onClick={model.scrollToBottom}
                        aria-label={__('Scroll to bottom')}
                        className={
                            // right-5 clears the scrollbar in the terminal's right gutter.
                            'absolute right-5 bottom-3 z-10 rounded-full bg-popover/90 p-2 text-foreground shadow-lg transition-colors hover:bg-popover'
                        }
                    >
                        <ChevronsDown className='h-4 w-4' />
                    </button>
                )}
            </div>
            {command.allowed && (
                <div className='flex flex-wrap items-center gap-2 border-t border-border bg-terminal/70 p-2'>
                    <ConsoleQuickCommands command={command} />
                    <div className='relative min-w-48 flex-1'>
                        <input
                            className={commandInputClass}
                            type='text'
                            placeholder={__('Type a command...')}
                            aria-label={__('Console command input.')}
                            disabled={command.disabled}
                            value={command.value}
                            onChange={(event) => command.setValue(event.currentTarget.value)}
                            onKeyDown={(event) => onCommandKey(command, event)}
                            autoCorrect='off'
                            autoCapitalize='none'
                        />
                        <div className={commandIconClass}>
                            <ChevronsRight className='h-4 w-4' />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

import type { KeyboardEvent } from 'react';
import { ChevronsDown, ChevronsRight, SendHorizontal } from 'lucide-react';
import { __, Button, cn, ConsoleToolbar, SpinnerOverlay, useConsoleExpanded } from '@/sdk';
import type { ServerConsoleCommand, ViewProps } from '@/sdk/theme';

const commandInputClass = [
    // 16px text on phones: smaller text makes iOS zoom the page in when the field takes focus.
    'peer h-11 w-full rounded-md border border-border bg-background/40 pr-3 pl-9 font-mono text-base text-foreground sm:h-9 sm:text-sm',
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
 * One framed console: its tools on top, the terminal, and the command line at the bottom. "Fill the window" lifts the frame over the whole page.
 */
export default function Terminal({ model, className }: ViewProps<'server.terminal'>) {
    const { command } = model;
    const expanded = useConsoleExpanded();

    return (
        <div
            data-ui='console-frame'
            data-expanded={expanded ? '' : undefined}
            role={expanded ? 'dialog' : undefined}
            aria-modal={expanded ? true : undefined}
            aria-label={expanded ? __('Console') : undefined}
            className={cn(
                'relative flex w-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-terminal shadow-lg',
                expanded &&
                    'fixed inset-0 z-[80] h-dvh rounded-none border-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]',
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
                {model.scrolledUp && (
                    <button
                        type='button'
                        onClick={model.scrollToBottom}
                        aria-label={__('Scroll to bottom')}
                        className={
                            // right-5 clears the scrollbar in the terminal's right gutter.
                            'absolute right-5 bottom-3 z-10 rounded-full bg-popover/90 p-3 text-foreground shadow-lg transition-colors hover:bg-popover sm:p-2'
                        }
                    >
                        <ChevronsDown className='h-4 w-4' />
                    </button>
                )}
            </div>
            {command.allowed && (
                <div className='flex items-center gap-2 border-t border-border bg-terminal/70 p-2'>
                    <div className='relative min-w-0 flex-1'>
                        <input
                            className={commandInputClass}
                            type='text'
                            enterKeyHint='send'
                            placeholder={__('Type a command...')}
                            aria-label={__('Console command input.')}
                            disabled={command.disabled}
                            value={command.value}
                            onChange={(event) => command.setValue(event.currentTarget.value)}
                            onKeyDown={(event) => onCommandKey(command, event)}
                            autoCorrect='off'
                            autoCapitalize='none'
                            spellCheck={false}
                        />
                        <div className={commandIconClass}>
                            <ChevronsRight className='h-4 w-4' />
                        </div>
                    </div>
                    {/* Phones have no obvious Enter key in every keyboard, so sending gets its own button there. */}
                    <button
                        type='button'
                        onClick={command.submit}
                        disabled={command.disabled || command.value.length === 0}
                        aria-label={__('Send command')}
                        className='inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-primary/15 text-foreground transition-colors hover:bg-primary/25 disabled:opacity-40 sm:hidden'
                    >
                        <SendHorizontal className='size-4' />
                    </button>
                </div>
            )}
        </div>
    );
}

import { useEffect, useState } from 'react';
import { File as FileIcon, Folder } from 'lucide-react';
import { Button, bytesToString, cn, Dialog } from '@/sdk';
import {
    copyName,
    registerFileConflictHost,
    useFileConflictPrompt,
    type ConflictChoice,
    type ConflictChoices,
    type ConflictItem,
    type ConflictPrompt,
} from './fileConflicts';
import { __ } from '@/i18n';

const OPTIONS: readonly { value: ConflictChoice; label: string; active: string }[] = [
    {
        value: 'overwrite',
        label: __('Overwrite'),
        active: 'bg-destructive text-destructive-foreground border-destructive',
    },
    { value: 'keep', label: __('Keep Both'), active: 'bg-primary text-primary-foreground border-primary' },
    { value: 'skip', label: __('Skip'), active: 'bg-muted text-foreground border-border' },
];

function Choices({
    value,
    canOverwrite,
    onChange,
}: {
    value?: ConflictChoice;
    canOverwrite: boolean;
    onChange: (choice: ConflictChoice) => void;
}) {
    return (
        <div className='flex flex-none rounded-lg border border-border bg-card p-0.5' role='radiogroup'>
            {OPTIONS.map((option) => {
                const disabled = option.value === 'overwrite' && !canOverwrite;

                return (
                    <button
                        key={option.value}
                        type='button'
                        role='radio'
                        aria-checked={value === option.value}
                        disabled={disabled}
                        title={disabled ? __('A folder cannot be overwritten.') : undefined}
                        onClick={() => onChange(option.value)}
                        className={cn(
                            'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-100',
                            value === option.value
                                ? option.active
                                : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                            disabled && 'cursor-not-allowed opacity-30 hover:bg-transparent'
                        )}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

function ConflictRow({
    item,
    value,
    onChange,
}: {
    item: ConflictItem;
    value?: ConflictChoice;
    onChange: (choice: ConflictChoice) => void;
}) {
    const slash = item.name.lastIndexOf('/');
    const Icon = item.isFolder ? Folder : FileIcon;

    return (
        <li className='flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm'>
            <div className='flex min-w-0 flex-1 basis-48 items-center gap-3'>
                <Icon className={cn('w-5 h-5 flex-none', item.isFolder ? 'text-accent' : 'text-muted-foreground')} />
                <div className='min-w-0 flex-1'>
                    <p className='truncate text-foreground' title={item.name}>
                        {slash >= 0 && <span className='text-muted-foreground'>{item.name.slice(0, slash + 1)}</span>}
                        {item.name.slice(slash + 1)}
                    </p>
                    {item.isFolder ? (
                        <p className='text-xs text-warning'>{__('A folder with this name exists')}</p>
                    ) : (
                        item.size !== undefined &&
                        item.existingSize !== undefined && (
                            <p className='text-xs text-muted-foreground tabular-nums'>
                                {bytesToString(item.existingSize)}
                                <span className='mx-1.5'>→</span>
                                <span className='text-foreground'>{bytesToString(item.size)}</span>
                            </p>
                        )
                    )}
                </div>
            </div>
            <Choices value={value} canOverwrite={item.canOverwrite} onChange={onChange} />
        </li>
    );
}

const conflictDescription = (prompt: ConflictPrompt): string =>
    prompt.kind === 'upload'
        ? __('{{count}} of the files you are uploading already exist in this folder.', { count: prompt.items.length })
        : __('{{count}} of the files in {{archive}} already exist in this folder.', {
              count: prompt.items.length,
              archive: prompt.archive ?? '',
          });

/** What "keep both" names a copy, and what happens to the files that do not clash. */
function ConflictNotes({ prompt }: { prompt: ConflictPrompt }) {
    const example = prompt.items.find((item) => !item.isFolder) ?? prompt.items[0];

    return (
        <div className='mt-4 space-y-1.5 text-sm text-muted-foreground'>
            {example && (
                <p>
                    {__('"Keep both" saves the new one under a new name, for example')}{' '}
                    <code className='rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground'>
                        {copyName(example.name.slice(example.name.lastIndexOf('/') + 1))}
                    </code>
                </p>
            )}
            {prompt.kind === 'upload' && prompt.others > 0 && (
                <p>{__('The other {{count}} files will be uploaded as usual.', { count: prompt.others })}</p>
            )}
            {prompt.kind === 'unarchive' && (
                <p>
                    {__(
                        'Everything else in the archive will be extracted as usual. Folders that already exist are merged.'
                    )}
                </p>
            )}
        </div>
    );
}

/**
 * Asks, per file, what to do with uploads and extracted files whose name is already taken.
 * Mounted once beside the file manager; nothing is picked by default, so a destructive
 * choice is always a deliberate one.
 */
export default function FileConflictDialog() {
    const pending = useFileConflictPrompt();
    const [choices, setChoices] = useState<ConflictChoices>({});

    useEffect(() => registerFileConflictHost(), []);

    // Every new question starts with nothing picked.
    useEffect(() => setChoices({}), [pending]);

    const prompt = pending?.prompt;
    const items = prompt?.items ?? [];
    const remaining = items.filter((item) => !choices[item.key]).length;
    const allSame = (choice: ConflictChoice) => items.length > 0 && items.every((item) => choices[item.key] === choice);
    const pickAll = (choice: ConflictChoice) =>
        setChoices(
            Object.fromEntries(
                items.map((item) => [item.key, choice === 'overwrite' && !item.canOverwrite ? 'keep' : choice])
            )
        );
    const upload = prompt?.kind === 'upload';
    const cancel = () => pending?.settle(null);
    const confirmLabel = upload ? __('Upload') : __('Unarchive');

    return (
        <Dialog
            open={!!pending}
            onClose={cancel}
            title={upload ? __('Files already exist') : __('Some files already exist')}
            description={prompt ? conflictDescription(prompt) : ''}
        >
            <Dialog.Icon type='warning' />
            <div className='mt-4 flex flex-wrap items-center justify-between gap-2'>
                <span className='text-xs text-muted-foreground'>{__('Apply to all')}</span>
                <div className='flex flex-wrap gap-1.5'>
                    {OPTIONS.map((option) => (
                        <button
                            key={option.value}
                            type='button'
                            onClick={() => pickAll(option.value)}
                            className={cn(
                                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-100',
                                allSame(option.value)
                                    ? option.active
                                    : 'border-border bg-card text-foreground hover:bg-muted'
                            )}
                        >
                            {__('All: {{choice}}', { choice: option.label })}
                        </button>
                    ))}
                </div>
            </div>
            <ul className='mt-2 max-h-72 overflow-y-auto rounded-xl border border-border bg-card divide-y divide-border'>
                {items.map((item) => (
                    <ConflictRow
                        key={item.key}
                        item={item}
                        value={choices[item.key]}
                        onChange={(choice) => setChoices((picked) => ({ ...picked, [item.key]: choice }))}
                    />
                ))}
            </ul>
            {prompt && <ConflictNotes prompt={prompt} />}
            <Dialog.Footer>
                <Button.Text onClick={cancel}>{upload ? __('Cancel Upload') : __('Cancel Unarchive')}</Button.Text>
                <Button disabled={remaining > 0} onClick={() => pending?.settle(choices)}>
                    {remaining > 0 ? __('{{count}} left to choose', { count: remaining }) : confirmLabel}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}

import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import { DocumentIcon, FolderIcon } from '@heroicons/react/outline';
import { Dialog } from '@/components/elements/dialog';
import { Button } from '@/components/elements/button/index';
import { bytesToString } from '@/lib/formatters';
import { ConflictChoice } from '@/api/server/files/unarchive';

import { __ } from '@/i18n';

export type { ConflictChoice };

export interface ConflictItem {
    /** Unique per item; for nested files the path relative to the current folder. */
    key: string;
    /** What is shown, e.g. "config.yml" or "plugins/Essentials/config.yml". */
    name: string;
    /** The thing already there is a folder (or the two are of different kinds). */
    isFolder: boolean;
    /** Only a file can replace a file; anything else can be kept as a copy or skipped. */
    canOverwrite: boolean;
    size?: number;
    existingSize?: number;
}

interface Props {
    open: boolean;
    title: string;
    description: string;
    items: ConflictItem[];
    /** Extra line under the list, e.g. how many other files go ahead as usual. */
    note?: string;
    cancelLabel: string;
    confirmLabel: string;
    onCancel: () => void;
    onConfirm: (choices: Record<string, ConflictChoice>) => void;
}

const OPTIONS: { value: ConflictChoice; label: string; active: string }[] = [
    { value: 'overwrite', label: 'Overwrite', active: 'bg-red-500/80 text-white border-red-400/60' },
    { value: 'keep', label: 'Keep Both', active: 'bg-primary-500 text-white border-primary-400/60' },
    { value: 'skip', label: 'Skip', active: 'bg-neutral-500 text-white border-neutral-400/60' },
];

/** "server.properties" -> "server (1).properties", keeping ".tar.gz" style endings together. */
export const copyName = (name: string, n = 1): string => {
    const match = name.match(/^(.+?)((?:\.tar)?\.[^.]+)$/);

    return match ? `${match[1]} (${n})${match[2]}` : `${name} (${n})`;
};

const Choices = ({
    value,
    canOverwrite,
    onChange,
}: {
    value?: ConflictChoice;
    canOverwrite: boolean;
    onChange: (choice: ConflictChoice) => void;
}) => (
    <div className={'flex flex-none rounded-lg border border-white/10 bg-black/20 p-0.5'} role={'radiogroup'}>
        {OPTIONS.map((option) => {
            const disabled = option.value === 'overwrite' && !canOverwrite;

            return (
                <button
                    key={option.value}
                    type={'button'}
                    role={'radio'}
                    aria-checked={value === option.value}
                    disabled={disabled}
                    title={disabled ? __('A folder cannot be overwritten.') : undefined}
                    onClick={() => onChange(option.value)}
                    className={classNames(
                        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-100',
                        value === option.value
                            ? option.active
                            : 'border-transparent text-neutral-300 hover:bg-white/10 hover:text-neutral-100',
                        disabled && 'cursor-not-allowed opacity-30 hover:bg-transparent hover:text-neutral-300'
                    )}
                >
                    {__(option.label)}
                </button>
            );
        })}
    </div>
);

export default ({ open, title, description, items, note, cancelLabel, confirmLabel, onCancel, onConfirm }: Props) => {
    const [choices, setChoices] = useState<Record<string, ConflictChoice>>({});

    // Every new question starts with nothing picked, so a destructive choice is never a default.
    useEffect(() => {
        if (open) setChoices({});
    }, [open]);

    const pick = (item: ConflictItem, choice: ConflictChoice) =>
        setChoices((current) => ({ ...current, [item.key]: choice }));

    const pickAll = (choice: ConflictChoice) =>
        setChoices(
            Object.fromEntries(
                items.map((item) => [item.key, choice === 'overwrite' && !item.canOverwrite ? 'keep' : choice])
            )
        );

    const remaining = items.filter((item) => !choices[item.key]).length;
    const allSame = (choice: ConflictChoice) => items.length > 0 && items.every((item) => choices[item.key] === choice);
    const example = items.find((item) => !item.isFolder) || items[0];

    return (
        <Dialog open={open} onClose={onCancel} title={title} description={description}>
            <Dialog.Icon type={'warning'} />
            <div className={'mt-4 flex flex-wrap items-center justify-between gap-2'}>
                <span className={'text-xs text-neutral-400'}>{__('Apply to all')}</span>
                <div className={'flex gap-1.5'}>
                    {OPTIONS.map((option) => (
                        <button
                            key={option.value}
                            type={'button'}
                            onClick={() => pickAll(option.value)}
                            className={classNames(
                                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-100',
                                allSame(option.value)
                                    ? option.active
                                    : 'border-white/10 bg-white/5 text-neutral-200 hover:bg-white/10'
                            )}
                        >
                            {__('All: {{choice}}', { choice: __(option.label) })}
                        </button>
                    ))}
                </div>
            </div>
            <ul
                className={
                    'mt-2 max-h-72 overflow-y-auto rounded-xl border border-white/10 bg-black/20 divide-y divide-white/5'
                }
            >
                {items.map((item) => {
                    const slash = item.name.lastIndexOf('/');

                    return (
                        <li
                            key={item.key}
                            className={'flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm'}
                        >
                            <div className={'flex min-w-0 flex-1 basis-48 items-center gap-3'}>
                                {item.isFolder ? (
                                    <FolderIcon className={'w-5 h-5 flex-none text-primary-300'} />
                                ) : (
                                    <DocumentIcon className={'w-5 h-5 flex-none text-neutral-400'} />
                                )}
                                <div className={'min-w-0 flex-1'}>
                                    <p className={'truncate text-neutral-100'} title={item.name}>
                                        {slash >= 0 && (
                                            <span className={'text-neutral-400'}>{item.name.slice(0, slash + 1)}</span>
                                        )}
                                        {item.name.slice(slash + 1)}
                                    </p>
                                    {item.isFolder ? (
                                        <p className={'text-2xs text-yellow-200/90'}>
                                            {__('A folder with this name exists')}
                                        </p>
                                    ) : (
                                        item.size !== undefined &&
                                        item.existingSize !== undefined && (
                                            <p className={'text-2xs text-neutral-400 tabular-nums'}>
                                                {bytesToString(item.existingSize)}
                                                <span className={'mx-1.5 text-neutral-500'}>→</span>
                                                <span className={'text-neutral-200'}>{bytesToString(item.size)}</span>
                                            </p>
                                        )
                                    )}
                                </div>
                            </div>
                            <Choices
                                value={choices[item.key]}
                                canOverwrite={item.canOverwrite}
                                onChange={(choice) => pick(item, choice)}
                            />
                        </li>
                    );
                })}
            </ul>
            <div className={'mt-4 space-y-1.5 text-sm text-neutral-300'}>
                {example && (
                    <p>
                        {__('"Keep both" saves the new one under a new name, for example')}{' '}
                        <code className={'rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-neutral-100'}>
                            {copyName(example.name.slice(example.name.lastIndexOf('/') + 1))}
                        </code>
                    </p>
                )}
                {note && <p className={'text-neutral-400'}>{note}</p>}
            </div>
            <Dialog.Footer>
                <Button.Text onClick={onCancel}>{cancelLabel}</Button.Text>
                <Button disabled={remaining > 0} onClick={() => onConfirm(choices)}>
                    {remaining > 0 ? __('{{count}} left to choose', { count: remaining }) : confirmLabel}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
};

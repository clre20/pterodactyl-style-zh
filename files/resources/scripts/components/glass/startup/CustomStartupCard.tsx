import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Braces, RotateCcw, Search, SquareTerminal } from 'lucide-react';
import { useCurrentServer } from '@/api/server/queries';
import { saveStartupCommand, type CustomStartupInfo } from '@/api/server/glass';
import { serverStartupQueryOptions, useServerStartup } from '@/api/server/startup/queries';
import Button from '@/components/elements/Button';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { Alert } from '@/components/elements/alert';
import { TextArea, TextInput } from '@/components/form/controls';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { eggText } from '@/lib/eggText';
import { isObject } from '@/lib/objects';
import { notifyHttpError } from '@/plugins/notifications';
import { usePermissions } from '@/plugins/usePermissions';

interface VariableChip {
    readonly name: string;
    readonly label: string;
    readonly value: string;
    readonly builtin: boolean;
}

type StartupData = NonNullable<ReturnType<typeof useServerStartup>['data']>;

/** What the theme's startup resource adds to the core's meta: whether the server may have its own command. */
function readCustomStartup(meta: StartupData['meta']): CustomStartupInfo | null {
    if (!meta || !('custom_startup' in meta) || !isObject(meta.custom_startup)) {
        return null;
    }

    return meta.custom_startup as CustomStartupInfo;
}

const BUILTIN_LABELS = new Map([
    ['SERVER_MEMORY', () => __('Memory (MiB)')],
    ['SERVER_IP', () => __('IP address')],
    ['SERVER_PORT', () => __('Port')],
]);

const variableChips = (info: CustomStartupInfo | null, data: StartupData | undefined): VariableChip[] => [
    ...(info?.builtins ?? []).map((builtin) => ({
        name: builtin.name,
        label: BUILTIN_LABELS.get(builtin.name)?.() ?? builtin.name,
        value: builtin.value,
        builtin: true,
    })),
    ...(data?.data ?? []).map(({ attributes }) => ({
        name: attributes.env_variable,
        label: eggText(attributes.name),
        value: attributes.server_value ?? attributes.default_value ?? '',
        builtin: false,
    })),
];

const fill = (command: string, chips: readonly VariableChip[]) =>
    chips.reduce((text, chip) => text.replaceAll(`{{${chip.name}}}`, chip.value), command);

/** The `{{NAME}}` placeholders in a command that no variable fills in. */
const unknownPlaceholders = (command: string, chips: readonly VariableChip[]) => {
    const known = new Set(chips.map((chip) => chip.name));

    return [...new Set([...command.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map((match) => match[1]!))].filter(
        (name) => !known.has(name)
    );
};

/** The variables beside the editor, each put in where the cursor is with a tap. */
function VariableList({
    chips,
    disabled,
    onInsert,
}: {
    chips: readonly VariableChip[];
    disabled: boolean;
    onInsert: (name: string) => void;
}) {
    const [filter, setFilter] = useState('');
    const needle = filter.trim().toLowerCase();
    const shown = needle
        ? chips.filter((chip) => chip.name.toLowerCase().includes(needle) || chip.label.toLowerCase().includes(needle))
        : chips;

    return (
        <div className='min-w-0'>
            <div className='mb-2 flex items-center gap-2'>
                <Braces aria-hidden className='size-4 text-accent' />
                <span className='text-sm font-medium'>{__('Variables')}</span>
            </div>
            {chips.length > 6 && (
                <div className='relative mb-2'>
                    <Search
                        aria-hidden
                        className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground'
                    />
                    <TextInput
                        value={filter}
                        onChange={(event) => setFilter(event.currentTarget.value)}
                        placeholder={__('Find a variable')}
                        aria-label={__('Find a variable')}
                        className='pl-8'
                    />
                </div>
            )}
            <ul data-motion='stagger' className='max-h-80 space-y-1.5 overflow-y-auto pr-1'>
                {shown.map((chip) => (
                    <li key={chip.name}>
                        <button
                            type='button'
                            disabled={disabled}
                            onClick={() => onInsert(chip.name)}
                            title={__('Insert {{token}}', { token: `{{${chip.name}}}` })}
                            className='flex w-full min-w-0 flex-col items-start rounded-md border border-border bg-background/40 px-3 py-2 text-left transition-colors hover:border-primary/60 hover:bg-primary/10 disabled:cursor-default disabled:hover:border-border disabled:hover:bg-background/40'
                        >
                            <span className='flex w-full items-center gap-2'>
                                <code className='min-w-0 truncate font-mono text-xs text-accent'>{`{{${chip.name}}}`}</code>
                                {chip.builtin && (
                                    <span className='ml-auto shrink-0 rounded-sm bg-muted px-1.5 text-xs text-muted-foreground'>
                                        {__('Panel')}
                                    </span>
                                )}
                            </span>
                            <span className='w-full truncate text-xs text-muted-foreground'>
                                {chip.label}
                                {chip.value !== '' && <span className='font-mono'> = {chip.value}</span>}
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function SaveActions({
    info,
    text,
    dirty,
    saving,
    onSave,
    onDiscard,
}: {
    info: CustomStartupInfo;
    text: string;
    dirty: boolean;
    saving: boolean;
    onSave: (command: string | null) => void;
    onDiscard: () => void;
}) {
    return (
        <div className='mt-4 flex flex-wrap items-center justify-end gap-2'>
            <p className='mr-auto text-xs text-muted-foreground'>
                {info.is_default && !dirty
                    ? __("This is the egg's default command.")
                    : __('Saved changes apply the next time the server starts.')}
            </p>
            {!info.is_default && (
                <Button.Text type='button' disabled={saving} onClick={() => onSave(null)} title={info.default}>
                    <RotateCcw className='mr-1.5 inline size-3.5' />
                    {__('Back to the default')}
                </Button.Text>
            )}
            {dirty && (
                <Button.Text type='button' disabled={saving} onClick={onDiscard}>
                    {__('Discard')}
                </Button.Text>
            )}
            <Button
                type='button'
                disabled={!dirty || saving || text.trim() === ''}
                isLoading={saving}
                onClick={() => onSave(text)}
            >
                {__('Save')}
            </Button>
        </div>
    );
}

/** Saving the command, or going back to the egg's when it is null. */
function useSaveCommand(uuid: string, onSaved: () => void) {
    const queryClient = useQueryClient();
    const [saving, setSaving] = useState(false);

    const save = async (command: string | null) => {
        setSaving(true);

        try {
            await saveStartupCommand(uuid, command);
            await queryClient.invalidateQueries({ queryKey: serverStartupQueryOptions(uuid).queryKey });
            onSaved();
            toast.success(__('Startup command saved'), {
                description: __('It is used the next time the server starts.'),
            });
        } catch (error) {
            notifyHttpError(error, __('Unable to save the startup command'));
        } finally {
            setSaving(false);
        }
    };

    return { saving, save };
}

/**
 * The server's own startup command (pterodactyl-style-zh), where an administrator allows it: an
 * editor with the variables beside it to put in with a tap, and the command as it will run.
 */
export default function CustomStartupCard({ className }: { className?: string }) {
    const server = useCurrentServer();
    const uuid = server?.attributes.uuid ?? '';
    const { data } = useServerStartup(uuid);
    const [canUpdate, canCommand] = usePermissions(['startup.update', 'tools.startup-command']);
    const canEdit = canUpdate && canCommand;
    const editor = useRef<HTMLTextAreaElement>(null);
    const [draft, setDraft] = useState<string | null>(null);
    const { saving, save } = useSaveCommand(uuid, () => setDraft(null));
    const info = readCustomStartup(data?.meta);
    const saved = data?.meta?.raw_startup_command ?? '';
    const text = draft ?? saved;
    const chips = useMemo(() => variableChips(info, data), [info, data]);

    if (!info?.allowed) {
        return null;
    }

    const unknown = unknownPlaceholders(text, chips);

    const insert = (name: string) => {
        const area = editor.current;
        const token = `{{${name}}}`;

        if (!area || !canEdit) {
            return;
        }

        const start = area.selectionStart ?? text.length;
        const end = area.selectionEnd ?? text.length;

        setDraft(text.slice(0, start) + token + text.slice(end));
        requestAnimationFrame(() => {
            area.focus();
            area.setSelectionRange(start + token.length, start + token.length);
        });
    };

    return (
        <TitledGreyBox
            title={__('Custom Startup Command')}
            icon={SquareTerminal}
            className={cn('glass-panel mt-8', className)}
        >
            <p className='mb-3 text-sm leading-relaxed text-muted-foreground'>
                {__(
                    "An administrator lets you write this server's startup command yourself. Put a variable in with {{token}}; tap one in the list to insert it where the cursor is.",
                    { token: '{{NAME}}' }
                )}
            </p>
            <div className='grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]'>
                <div className='min-w-0'>
                    <TextArea
                        ref={editor}
                        aria-label={__('Custom Startup Command')}
                        value={text}
                        readOnly={!canEdit}
                        rows={4}
                        spellCheck={false}
                        autoCapitalize='none'
                        autoCorrect='off'
                        onChange={(event) => setDraft(event.currentTarget.value)}
                        className='w-full resize-y font-mono text-sm leading-relaxed'
                    />
                    {unknown.length > 0 && (
                        <Alert type='warning' className='mt-3'>
                            {__('No variable fills in {{names}}; it stays as typed.', {
                                names: unknown.map((name) => `{{${name}}}`).join(', '),
                            })}
                        </Alert>
                    )}
                    <p className='mt-3 mb-1 text-xs font-medium text-muted-foreground'>{__('As it will run')}</p>
                    <pre className='max-h-40 overflow-auto rounded-sm bg-terminal px-3 py-2 font-mono text-xs whitespace-pre-wrap break-all text-terminal-foreground'>
                        {fill(text, chips) || ' '}
                    </pre>
                    {canEdit && (
                        <SaveActions
                            info={info}
                            text={text}
                            dirty={draft !== null && draft !== saved}
                            saving={saving}
                            onSave={(command) => void save(command)}
                            onDiscard={() => setDraft(null)}
                        />
                    )}
                </div>
                <VariableList chips={chips} disabled={!canEdit} onInsert={insert} />
            </div>
        </TitledGreyBox>
    );
}

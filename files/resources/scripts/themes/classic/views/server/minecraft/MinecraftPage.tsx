import { useMemo, useState, type FormEvent } from 'react';
import {
    Ban,
    Box,
    Crown,
    FileText,
    Layers,
    ListChecks,
    Package,
    RotateCw,
    SearchCheck,
    SlidersHorizontal,
    UserPlus,
    Users,
    Wand2,
    X,
    type LucideIcon,
} from 'lucide-react';
import { __ } from '@/sdk';
import {
    Alert,
    applyProperties,
    Badge,
    Button,
    cn,
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
    Input,
    isValidPlayerName,
    MinecraftAddons,
    MinecraftCrashAnalyzer,
    MinecraftMotdDesigner,
    MinecraftPlayerActions,
    MinecraftVersionPanel,
    parseProperties,
    PlayerHead,
    propertyFormGroups,
    Select,
    Spinner,
    ServerContentBlock,
    Switch,
    TextArea,
    TitledGreyBox,
    useMinecraftServer,
    usePermissions,
    type MinecraftProperties,
    type MinecraftPropertyField,
} from '@/sdk';
import type { MinecraftListEntry, MinecraftListName, MinecraftPageModel, ViewProps } from '@/sdk/theme';
import { usePending } from '../usePending';

interface Props {
    model: MinecraftPageModel;
}

/** The unsaved edit of server.properties, shared so the whitelist switch keeps it in step. */
interface DraftProps extends Props {
    draft: string | null;
    setDraft: (update: (draft: string | null) => string | null) => void;
}

const LISTS: readonly MinecraftListName[] = ['whitelist', 'ops', 'banned'];

const listIcons = { whitelist: ListChecks, ops: Crown, banned: Ban } satisfies Record<MinecraftListName, LucideIcon>;

const listLabel = (list: MinecraftListName) =>
    ({ whitelist: __('Whitelist'), ops: __('Operators'), banned: __('Banned') })[list];

const listEmpty = (list: MinecraftListName) =>
    ({
        whitelist: __('Nobody is on the whitelist yet.'),
        ops: __('There are no operators yet.'),
        banned: __('Nobody is banned.'),
    })[list];

function StatusCard({ model }: Props) {
    const [kicking, track] = usePending();
    const { status } = model;
    const canKick = model.permissions.console && model.state === 'running';

    let body;

    if (model.state !== 'running') {
        body = <p className='text-sm text-muted-foreground'>{__('The server is not running.')}</p>;
    } else if (!status) {
        body = <Spinner size='small' />;
    } else if (status.reachable) {
        body = (
            <>
                <div className='flex items-end gap-2'>
                    <span className='text-4xl font-bold tabular-nums text-foreground'>{status.players.online}</span>
                    <span className='pb-1 text-sm text-muted-foreground'>
                        {__('/ {{max}} players online', { max: status.players.max })}
                    </span>
                </div>
                {status.version && <p className='mt-2 text-sm'>{status.version}</p>}
                {status.motd && <p className='mt-1 break-words text-sm text-muted-foreground'>{status.motd}</p>}
                {status.players.sample.length > 0 && (
                    <ul className='mt-4 space-y-1.5'>
                        {status.players.sample.map((player) => (
                            <li
                                key={player}
                                className='flex items-center gap-2.5 rounded-md bg-muted py-1.5 pr-1.5 pl-2 text-sm'
                            >
                                <PlayerHead name={player} className='size-7' />
                                <span className='min-w-0 flex-1 truncate font-mono'>{player}</span>
                                <span className='size-2 flex-none rounded-full bg-success' aria-hidden />
                                {canKick && isValidPlayerName(player) && (
                                    <>
                                        <Button.Text
                                            size='xsmall'
                                            disabled={kicking}
                                            onClick={() => track(model.actions.kick(player))}
                                            className='hidden sm:inline-flex'
                                        >
                                            {__('Kick')}
                                        </Button.Text>
                                        <MinecraftPlayerActions name={player} />
                                    </>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </>
        );
    } else {
        body = (
            <p className='text-sm leading-relaxed text-muted-foreground'>
                {__(
                    'The server is running, but the panel could not ask it for its status. It may still be starting, or the game port is not reachable from the panel.'
                )}
            </p>
        );
    }

    return (
        <TitledGreyBox title={__('Server Status')} icon={Box} className='lg:col-span-1'>
            {body}
        </TitledGreyBox>
    );
}

function PlayersNotice({ model, canManage }: Props & { canManage: boolean }) {
    if (model.mode === 'files') {
        return (
            <Alert type='info' className='mb-4'>
                {__(
                    'The server is stopped, so changes are written straight to its files and apply the next time it starts.'
                )}
            </Alert>
        );
    }

    if (model.mode || !canManage) {
        return null;
    }

    return (
        <Alert type='warning' className='mb-4'>
            {model.state === 'running' || model.state === 'offline'
                ? __('You do not have permission to change these lists right now.')
                : __('The server is starting or stopping. The lists can be changed once it has finished.')}
        </Alert>
    );
}

const entryDetail = (list: MinecraftListName, entry: MinecraftListEntry): string | null => {
    if (list === 'ops' && entry.level) {
        return __('Level {{level}}', { level: entry.level });
    }

    return list === 'banned' ? (entry.reason ?? null) : null;
};

interface PlayerListProps extends Props {
    list: MinecraftListName;
    canManage: boolean;
    busy: boolean;
    track: (action: Promise<unknown>) => void;
}

function PlayerList({ model, list, canManage, busy, track }: PlayerListProps) {
    const entries = model.lists.data?.[list];

    if (!model.permissions.read) {
        return (
            <p className='py-6 text-center text-sm text-balance break-keep wrap-anywhere text-muted-foreground'>
                {__('You do not have permission to read these lists.')}
            </p>
        );
    }

    if (model.lists.error) {
        return <Alert type='danger'>{model.lists.error}</Alert>;
    }

    if (!entries) {
        return <Spinner size='small' centered />;
    }

    if (entries.length === 0) {
        return (
            <p className='py-6 text-center text-sm text-balance break-keep wrap-anywhere text-muted-foreground'>
                {listEmpty(list)}
            </p>
        );
    }

    const removeLabel = list === 'banned' ? __('Unban') : __('Remove');

    return (
        <ul className='grid grid-cols-1 gap-1.5 sm:grid-cols-2'>
            {entries.map((entry) => {
                const detail = entryDetail(list, entry);

                return (
                    <li key={entry.name} className='flex items-center gap-3 rounded-md bg-muted px-3 py-2'>
                        <PlayerHead name={entry.name} className='size-7' />
                        <span className='min-w-0 flex-1'>
                            <span className='block truncate font-mono text-sm'>{entry.name}</span>
                            {detail && <span className='block truncate text-xs text-muted-foreground'>{detail}</span>}
                        </span>
                        {canManage && (
                            <Button.Text
                                size='xsmall'
                                disabled={!model.mode || busy}
                                title={removeLabel}
                                aria-label={__('{{action}} {{name}}', { action: removeLabel, name: entry.name })}
                                onClick={() => track(model.actions.removePlayer(list, entry.name))}
                            >
                                <X className='size-3.5' />
                            </Button.Text>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

function PlayersCard({ model, setDraft }: DraftProps) {
    const [list, setList] = useState<MinecraftListName>('whitelist');
    const [name, setName] = useState('');
    const [busy, track] = usePending();
    const { mode, permissions } = model;
    const canManage = permissions.console || permissions.write;
    const properties = useMemo(() => parseProperties(model.properties.content ?? ''), [model.properties.content]);
    const whitelistOn = properties['white-list'] === 'true';

    const submit = (event: FormEvent) => {
        event.preventDefault();
        const value = name.trim();

        if (value) {
            track(model.actions.addPlayer(list, value).then(() => setName('')));
        }
    };

    const setWhitelist = (enabled: boolean) =>
        track(
            model.actions
                .setWhitelist(enabled)
                .then(() =>
                    setDraft((draft) =>
                        draft === null ? null : applyProperties(draft, { 'white-list': String(enabled) })
                    )
                )
        );

    return (
        <TitledGreyBox title={__('Players')} icon={Users} className='lg:col-span-2'>
            <div className='mb-4 flex flex-wrap items-center gap-2' role='tablist'>
                {LISTS.map((key) => {
                    const Icon = listIcons[key];
                    const count = model.lists.data?.[key].length;

                    return (
                        <Button.Text
                            key={key}
                            role='tab'
                            aria-selected={list === key}
                            isSecondary={list !== key}
                            onClick={() => setList(key)}
                        >
                            <Icon className='mr-2 inline size-4' />
                            {listLabel(key)}
                            {count !== undefined && (
                                <Badge size='sm' variant='soft' className='ml-2 tabular-nums'>
                                    {count}
                                </Badge>
                            )}
                        </Button.Text>
                    );
                })}
                {list === 'whitelist' && 'white-list' in properties && (
                    <Switch
                        className='ml-auto'
                        controlPosition='end'
                        label={whitelistOn ? __('Whitelist is on') : __('Whitelist is off')}
                        checked={whitelistOn}
                        disabled={!mode || busy}
                        onChange={setWhitelist}
                    />
                )}
            </div>

            {canManage && (
                <form onSubmit={submit} className='mb-4 flex gap-2'>
                    <Input
                        className='flex-1'
                        value={name}
                        onChange={(event) => setName(event.currentTarget.value)}
                        placeholder={__('Player name')}
                        aria-label={__('Player name')}
                        maxLength={17}
                        disabled={!mode}
                        autoCapitalize='none'
                        autoCorrect='off'
                        spellCheck={false}
                    />
                    <Button type='submit' disabled={!mode || busy || name.trim() === ''} className='flex-none'>
                        {list === 'banned' ? (
                            <Ban className='mr-2 inline size-4' />
                        ) : (
                            <UserPlus className='mr-2 inline size-4' />
                        )}
                        {list === 'banned' ? __('Ban') : __('Add')}
                    </Button>
                </form>
            )}
            <PlayersNotice model={model} canManage={canManage} />
            <PlayerList model={model} list={list} canManage={canManage} busy={busy} track={track} />
        </TitledGreyBox>
    );
}

function PropertyControl({
    field,
    value,
    disabled,
    onChange,
}: {
    field: MinecraftPropertyField;
    value: string;
    disabled: boolean;
    onChange: (value: string) => void;
}) {
    const id = `mc-${field.key}`;

    switch (field.type) {
        case 'toggle':
            return (
                <Switch
                    id={id}
                    controlPosition='end'
                    label={field.label}
                    description={field.help}
                    checked={value === 'true'}
                    disabled={disabled}
                    onChange={(checked) => onChange(String(checked))}
                />
            );
        case 'select': {
            const options = field.options.map(([option, label]) => ({ value: option, label }));

            if (!field.options.some(([option]) => option === value)) {
                options.unshift({ value, label: value });
            }

            return (
                <Select
                    id={id}
                    value={value}
                    disabled={disabled}
                    options={options}
                    onChange={(selected) => onChange(String(selected))}
                />
            );
        }

        case 'number':
            return (
                <Input
                    id={id}
                    type='number'
                    value={value}
                    disabled={disabled}
                    min={field.min}
                    max={field.max}
                    onChange={(event) => onChange(event.currentTarget.value)}
                />
            );
        case 'text':
            return (
                <Input
                    id={id}
                    type={field.secret ? 'password' : 'text'}
                    autoComplete={field.secret ? 'new-password' : 'off'}
                    spellCheck={false}
                    value={value}
                    disabled={disabled}
                    maxLength={field.maxLength}
                    onChange={(event) => onChange(event.currentTarget.value)}
                />
            );
    }
}

interface PropertiesFormProps {
    original: MinecraftProperties;
    values: MinecraftProperties;
    disabled: boolean;
    onChange: (changes: MinecraftProperties) => void;
}

function PropertyKey({ field }: { field: MinecraftPropertyField }) {
    // A setting the form does not know is labelled by its key already.
    return field.label === field.key ? null : (
        <span className='ml-2 font-mono text-xs font-normal text-muted-foreground'>{field.key}</span>
    );
}

function PropertiesForm({ original, values, disabled, onChange }: PropertiesFormProps) {
    return propertyFormGroups(original).map((group) => (
        <section key={group.id} className='mb-6'>
            <h3 className='mb-3 text-xs font-semibold text-muted-foreground'>{group.title}</h3>
            <div className='grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2'>
                {group.fields.map((field) => (
                    <div key={field.key} className='min-w-0'>
                        {field.type !== 'toggle' && (
                            <>
                                <label
                                    htmlFor={`mc-${field.key}`}
                                    className={cn(
                                        'block text-sm font-medium',
                                        field.label === field.key && 'font-mono'
                                    )}
                                >
                                    {field.label}
                                    <PropertyKey field={field} />
                                </label>
                                {field.help && (
                                    <p className='mb-1.5 mt-0.5 text-xs text-muted-foreground'>{field.help}</p>
                                )}
                            </>
                        )}
                        <PropertyControl
                            field={field}
                            value={values[field.key] ?? ''}
                            disabled={disabled}
                            onChange={(value) => onChange({ [field.key]: value })}
                        />
                    </div>
                ))}
            </div>
        </section>
    ));
}

const propertiesFooter = (view: 'form' | 'text', justSaved: boolean, dirty: boolean, changed: number): string => {
    if (justSaved && !dirty) {
        return __('Saved. Restart the server for the changes to take effect.');
    }

    if (dirty) {
        return __('{{n}} unsaved changes', { n: Math.max(changed, 1) });
    }

    return view === 'form'
        ? __('Every setting in server.properties is listed. Restart the server after saving.')
        : __('Lines starting with # are comments.');
};

function PropertiesMissing() {
    return (
        <Empty size='compact'>
            <EmptyHeader>
                <EmptyMedia variant='icon'>
                    <SlidersHorizontal />
                </EmptyMedia>
                <EmptyTitle>{__('server.properties was not found')}</EmptyTitle>
                <EmptyDescription>
                    {__(
                        'The file is created the first time the server starts. Proxies such as Velocity and BungeeCord do not use it.'
                    )}
                </EmptyDescription>
            </EmptyHeader>
        </Empty>
    );
}

function PropertiesViewToggle({ view, setView }: { view: 'form' | 'text'; setView: (view: 'form' | 'text') => void }) {
    return (
        <div role='group' className='flex gap-1'>
            {(['form', 'text'] as const).map((key) => (
                <Button.Text
                    key={key}
                    size='xsmall'
                    aria-pressed={view === key}
                    isSecondary={view !== key}
                    onClick={() => setView(key)}
                >
                    {key === 'form' ? (
                        <SlidersHorizontal className='mr-1.5 inline size-3.5' />
                    ) : (
                        <FileText className='mr-1.5 inline size-3.5' />
                    )}
                    {key === 'form' ? __('Form') : __('Text')}
                </Button.Text>
            ))}
        </div>
    );
}

interface PropertiesEditorProps extends DraftProps {
    view: 'form' | 'text';
    /** Kept by the card so the restart hint survives the file reloading after a save. */
    justSaved: boolean;
    setJustSaved: (saved: boolean) => void;
}

function PropertiesEditor({ model, draft, setDraft, view, justSaved, setJustSaved }: PropertiesEditorProps) {
    const [saving, track] = usePending();
    const [restarting, trackRestart] = usePending();
    const saved = model.properties.content;
    const text = draft ?? saved ?? '';
    const dirty = draft !== null && saved !== null && draft !== saved;
    const canWrite = model.permissions.write;
    const canRestart = justSaved && !dirty && model.permissions.restart && model.state === 'running';
    const original = useMemo(() => parseProperties(saved ?? ''), [saved]);
    const values = useMemo(() => parseProperties(text), [text]);
    const changed = useMemo(
        () =>
            [...new Set([...Object.keys(values), ...Object.keys(original)])].filter(
                (key) => values[key] !== original[key]
            ).length,
        [values, original]
    );

    const edit = (next: string) => {
        setJustSaved(false);
        setDraft(() => next);
    };

    const save = () => {
        const content = text;

        track(
            model.actions.saveProperties(content).then(() => {
                setDraft((current) => (current === content ? null : current));
                setJustSaved(true);
            })
        );
    };

    return (
        <>
            {view === 'text' ? (
                <TextArea
                    aria-label='server.properties'
                    className='mb-4 h-[28rem] w-full resize-y font-mono text-xs leading-relaxed'
                    value={text}
                    readOnly={!canWrite}
                    spellCheck={false}
                    onChange={(event) => edit(event.currentTarget.value)}
                />
            ) : (
                <PropertiesForm
                    original={original}
                    values={values}
                    disabled={!canWrite}
                    onChange={(changes) => edit(applyProperties(text, changes))}
                />
            )}
            <div className='flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4'>
                <p className='mr-auto text-sm text-muted-foreground'>
                    {propertiesFooter(view, justSaved, dirty, changed)}
                </p>
                {dirty && (
                    <Button.Text disabled={saving} onClick={() => setDraft(() => null)}>
                        {__('Discard')}
                    </Button.Text>
                )}
                {canRestart && (
                    <Button.Text
                        disabled={restarting}
                        onClick={() => trackRestart(model.actions.restart().then(() => setJustSaved(false)))}
                    >
                        <RotateCw className='mr-2 inline size-4' />
                        {__('Restart now')}
                    </Button.Text>
                )}
                {canWrite && (
                    <Button onClick={save} disabled={saving || !dirty} isLoading={saving}>
                        {__('Save')}
                    </Button>
                )}
            </div>
        </>
    );
}

function PropertiesBody(props: PropertiesEditorProps) {
    const { model } = props;

    if (!model.permissions.read) {
        return (
            <p className='text-sm text-muted-foreground'>
                {__('You do not have permission to read server.properties.')}
            </p>
        );
    }

    if (model.properties.error) {
        return <Alert type='danger'>{model.properties.error}</Alert>;
    }

    if (model.properties.loading) {
        return <Spinner size='small' centered />;
    }

    return model.properties.exists ? <PropertiesEditor {...props} /> : <PropertiesMissing />;
}

function PropertiesCard(props: DraftProps) {
    const [view, setView] = useState<'form' | 'text'>('form');
    const [justSaved, setJustSaved] = useState(false);

    return (
        <TitledGreyBox
            icon={SlidersHorizontal}
            title={
                <span>
                    {__('Server Settings')}
                    <span className='ml-2 font-mono text-xs font-normal text-muted-foreground'>server.properties</span>
                </span>
            }
            actions={props.model.properties.exists ? <PropertiesViewToggle view={view} setView={setView} /> : undefined}
        >
            <PropertiesBody view={view} justSaved={justSaved} setJustSaved={setJustSaved} {...props} />
        </TitledGreyBox>
    );
}

type MinecraftTab = 'players' | 'addons' | 'version' | 'motd' | 'settings' | 'crash';

/** Each tab shows for those who hold its Minecraft permission (Subusers → minecraft.*). */
const TABS: readonly { key: MinecraftTab; icon: LucideIcon; label: () => string; permission: string }[] = [
    { key: 'players', icon: Users, label: () => __('Players'), permission: 'minecraft.players' },
    { key: 'addons', icon: Package, label: () => __('Mods & Plugins'), permission: 'minecraft.addons' },
    { key: 'version', icon: Layers, label: () => __('Version & Core'), permission: 'minecraft.version' },
    { key: 'motd', icon: Wand2, label: () => __('MOTD'), permission: 'minecraft.motd' },
    { key: 'settings', icon: SlidersHorizontal, label: () => __('Settings'), permission: 'minecraft.settings' },
    { key: 'crash', icon: SearchCheck, label: () => __('Crash Analysis'), permission: 'minecraft.crash' },
];

const TAB_KEY = 'panel:minecraft:tab';

const isTab = (value: string | null): value is MinecraftTab => TABS.some((tab) => tab.key === value);

function readTab(): MinecraftTab {
    try {
        const stored = sessionStorage.getItem(TAB_KEY);

        return isTab(stored) ? stored : 'players';
    } catch {
        return 'players';
    }
}

/** The tools in tabs; on phones the tab bar scrolls sideways. */
function MinecraftTabs({
    tabs,
    tab,
    setTab,
}: {
    tabs: typeof TABS;
    tab: MinecraftTab;
    setTab: (tab: MinecraftTab) => void;
}) {
    return (
        <div
            role='tablist'
            aria-label={__('Minecraft')}
            className='mb-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap'
        >
            {tabs.map(({ key, icon: Icon, label }) => (
                <button
                    key={key}
                    type='button'
                    role='tab'
                    aria-selected={tab === key}
                    onClick={() => setTab(key)}
                    className={cn(
                        'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm transition-colors',
                        tab === key
                            ? 'border-primary/60 bg-primary/15 text-foreground'
                            : 'border-border bg-card/60 text-muted-foreground hover:text-foreground'
                    )}
                >
                    <Icon aria-hidden className='size-4' />
                    {label()}
                </button>
            ))}
        </div>
    );
}

export default function MinecraftPage({ model, className }: ViewProps<'page.server.minecraft'>) {
    const [draft, setDraft] = useState<string | null>(null);
    const [stored, setTabState] = useState<MinecraftTab>(readTab);
    const info = useMinecraftServer();
    const allowed = usePermissions(TABS.map((entry) => entry.permission));
    const tabs = TABS.filter((_, index) => allowed[index]);
    const tab = tabs.some((entry) => entry.key === stored) ? stored : (tabs[0]?.key ?? stored);

    const setTab = (next: MinecraftTab) => {
        setTabState(next);
        try {
            sessionStorage.setItem(TAB_KEY, next);
        } catch {
            // Only remembered while the page is open.
        }
    };

    if (!model.isMinecraft) {
        return (
            <ServerContentBlock title={__('Minecraft')} className={className}>
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant='icon'>
                            <Box />
                        </EmptyMedia>
                        <EmptyTitle>{__('This is not a Minecraft server')}</EmptyTitle>
                        <EmptyDescription>
                            {__('The Minecraft tools are only available for servers that run Minecraft.')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            </ServerContentBlock>
        );
    }

    return (
        <ServerContentBlock title={__('Minecraft')} className={className}>
            {tabs.length === 0 ? (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant='icon'>
                            <Box />
                        </EmptyMedia>
                        <EmptyTitle>{__('No Minecraft tools for you here')}</EmptyTitle>
                        <EmptyDescription>
                            {__('The server owner has not given you any of the Minecraft permissions.')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <MinecraftTabs tabs={tabs} tab={tab} setTab={setTab} />
            )}
            {tabs.length > 0 && tab === 'players' && (
                <div key='players' data-motion='panel' className='grid grid-cols-1 gap-4 lg:grid-cols-3'>
                    <StatusCard model={model} />
                    <PlayersCard model={model} draft={draft} setDraft={setDraft} />
                </div>
            )}
            {tabs.length > 0 && tab !== 'players' && (
                <div key={tab} data-motion='panel'>
                    {tab === 'addons' && <MinecraftAddons info={info} />}
                    {tab === 'version' && <MinecraftVersionPanel info={info} />}
                    {tab === 'motd' && <MinecraftMotdDesigner model={model} />}
                    {tab === 'settings' && <PropertiesCard model={model} draft={draft} setDraft={setDraft} />}
                    {tab === 'crash' && <MinecraftCrashAnalyzer uuid={info.uuid} />}
                </div>
            )}
        </ServerContentBlock>
    );
}

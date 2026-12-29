import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
    Box,
    CheckCircle2,
    Coffee,
    Download,
    ExternalLink,
    Layers,
    Loader2,
    Search,
    Sparkles,
    XCircle,
} from 'lucide-react';
import { httpErrorToHuman } from '@/api/http';
import {
    coreInstallQueryKey,
    coreTypesQueryKey,
    installCore,
    useCoreBuilds,
    useCoreInstall,
    useCoreTypes,
    useCoreVersions,
    type CoreBuild,
    type CoreInstallProgress,
    type CoreType,
    type CoreVersion,
} from '@/api/server/glass';
import Button from '@/components/elements/Button';
import Spinner from '@/components/elements/Spinner';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { Alert } from '@/components/elements/alert';
import { Dialog } from '@/components/elements/dialog';
import { TextInput } from '@/components/form/controls';
import Select from '@/components/ui/Select';
import Switch from '@/components/ui/Switch';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { bytesToString } from '@/lib/formatters';
import type { MinecraftLoader } from '@/lib/minecraftTools';
import { usePermissions } from '@/plugins/usePermissions';
import { useServerStatus } from '@/state/server';
import type { MinecraftServerInfo } from './useMinecraftServer';

/** The loader the panel detected, as MCJars names the core. */
const CORE_OF = new Map<MinecraftLoader, string>([
    ['vanilla', 'VANILLA'],
    ['paper', 'PAPER'],
    ['purpur', 'PURPUR'],
    ['folia', 'FOLIA'],
    ['spigot', 'SPIGOT'],
    ['bukkit', 'SPIGOT'],
    ['velocity', 'VELOCITY'],
    ['bungeecord', 'BUNGEECORD'],
    ['waterfall', 'WATERFALL'],
    ['fabric', 'FABRIC'],
    ['quilt', 'QUILT'],
    ['forge', 'FORGE'],
    ['neoforge', 'NEOFORGE'],
]);

const groupTitle = (group: string) =>
    ({
        recommended: __('Recommended'),
        established: __('Established'),
        experimental: __('Experimental'),
        miscellaneous: __('More cores'),
        limbos: __('Limbo servers'),
    })[group] ?? group;

const compact = (value: number) =>
    new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);

/** "1.21.4" → "1.21", "26.4.1" → "26.4", "24w14a" → snapshots. */
const majorOf = (version: string) => /^(\d+\.\d+)/.exec(version)?.[1] ?? __('Other');

const isRelease = (version: CoreVersion) => version.type === 'release';

function CoreIcon({ core, className }: { core: CoreType; className?: string }) {
    const [failed, setFailed] = useState(false);

    return core.icon && !failed ? (
        <img
            src={core.icon}
            alt=''
            decoding='async'
            onError={() => setFailed(true)}
            className={cn('size-9 shrink-0 rounded-md object-contain', className)}
        />
    ) : (
        <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-md bg-muted', className)}>
            <Box className='size-5 text-muted-foreground' />
        </span>
    );
}

type InstallState = CoreInstallProgress;

/** What the install did about Java, for the version it put in. */
function javaNote(java: NonNullable<InstallState['java']>): string {
    if (java.changed) {
        return __('Switched the Docker image to Java {{java}}.', { java: java.needed });
    }

    return java.image
        ? __('This version needs Java {{java}}; pick it on the Startup page if the server does not start.', {
              java: java.needed,
          })
        : __('This version needs Java {{java}}, which this egg has no image for. Ask an administrator.', {
              java: java.needed,
          });
}

function InstallDone({ data, onDone }: { data: InstallState; onDone: () => void }) {
    return (
        <div data-motion='panel' className='rounded-xl border border-success/40 bg-success/5 p-4'>
            <p className='flex items-center gap-2 text-sm font-semibold'>
                <CheckCircle2 aria-hidden className='size-5 text-success' />
                {__('{{type}} {{version}} (build {{build}}) is installed', {
                    type: data.type,
                    version: data.version,
                    build: data.build,
                })}
            </p>
            {data.java?.needed && (
                <p className='mt-2 text-sm text-muted-foreground'>
                    <Coffee aria-hidden className='mr-1 inline size-4' />
                    {javaNote(data.java)}
                </p>
            )}
            <div className='mt-4 flex justify-end'>
                <Button onClick={onDone}>{__('Done')}</Button>
            </div>
        </div>
    );
}

function InstallRunning({ data }: { data: InstallState }) {
    const downloads = data.downloads ?? [];
    const total = downloads.reduce((sum, file) => sum + file.size, 0);
    const done = downloads.reduce((sum, file) => sum + Math.min(file.done, file.size || file.done), 0);
    // Until the sizes are known the bar shows that something is happening.
    const percent = total > 0 ? Math.round((done / total) * 100) : 15;

    return (
        <div className='rounded-xl border border-border p-4'>
            <p className='flex items-center gap-2 text-sm font-medium'>
                <Loader2 aria-hidden className='size-4 animate-spin text-accent' />
                {__('Installing {{type}} {{version}} — step {{step}} of {{steps}}', {
                    type: data.type,
                    version: data.version,
                    step: data.step,
                    steps: data.steps,
                })}
            </p>
            {downloads.length > 0 && (
                <>
                    <div className='mt-3 h-2 overflow-hidden rounded-full bg-muted'>
                        <div
                            className='h-full rounded-full bg-primary transition-[width] duration-500'
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                    <p className='mt-1.5 text-xs text-muted-foreground'>
                        {downloads.map((file) => file.file).join(', ')}
                        {total > 0 && ` · ${bytesToString(done)} / ${bytesToString(total)}`}
                    </p>
                </>
            )}
            <p className='mt-3 text-xs text-muted-foreground'>
                {__('You can leave this page; the install carries on.')}
            </p>
        </div>
    );
}

function InstallProgress({ uuid, onDone }: { uuid: string; onDone: () => void }) {
    const { data } = useCoreInstall(uuid, true);
    const queryClient = useQueryClient();

    // Once it is in, the page knows the new core and version.
    useEffect(() => {
        if (data?.status === 'done') {
            void queryClient.invalidateQueries({ queryKey: coreTypesQueryKey(uuid) });
        }
    }, [data?.status, queryClient, uuid]);

    if (!data || data.status === 'idle') {
        return <Spinner centered />;
    }

    if (data.status === 'failed') {
        return (
            <Alert type='danger'>
                <XCircle aria-hidden className='mr-1.5 inline size-4' />
                {__('The install stopped: {{message}}', { message: data.message ?? __('unknown error') })}
            </Alert>
        );
    }

    return data.status === 'done' ? <InstallDone data={data} onDone={onDone} /> : <InstallRunning data={data} />;
}

interface VersionFilter {
    channel: 'release' | 'all';
    supportedOnly: boolean;
    major: string;
    search: string;
}

const matches = (entry: CoreVersion, filter: VersionFilter) => {
    if (filter.channel === 'release' && !isRelease(entry)) {
        return false;
    }

    if (filter.supportedOnly && !entry.supported) {
        return false;
    }

    const search = filter.search.trim();

    if (search) {
        return entry.id.includes(search);
    }

    return filter.major === '' || majorOf(entry.id) === filter.major;
};

/** Quick picks: the version the server runs now, and the newest release. */
function VersionSuggestions({
    current,
    latest,
    onPick,
}: {
    current: string | null;
    latest: string | null;
    onPick: (version: string) => void;
}) {
    if (!current && !latest) {
        return null;
    }

    return (
        <div className='flex flex-wrap gap-2'>
            {current && (
                <button
                    type='button'
                    onClick={() => onPick(current)}
                    className='inline-flex items-center gap-1.5 rounded-full border border-success/50 bg-success/10 px-3 py-1.5 text-xs text-foreground'
                >
                    <Sparkles aria-hidden className='size-3.5 text-success' />
                    {__('Suggested: {{version}}, what the server runs now', { version: current })}
                </button>
            )}
            {latest && latest !== current && (
                <button
                    type='button'
                    onClick={() => onPick(latest)}
                    className='inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground'
                >
                    {__('Newest release: {{version}}', { version: latest })}
                </button>
            )}
        </div>
    );
}

function VersionFilters({
    filter,
    majors,
    onChange,
}: {
    filter: VersionFilter;
    majors: readonly string[];
    onChange: (patch: Partial<VersionFilter>) => void;
}) {
    return (
        <>
            <div className='grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1.2fr]'>
                <Select
                    value={filter.channel}
                    aria-label={__('Channel')}
                    options={[
                        { value: 'release', label: __('Releases') },
                        { value: 'all', label: __('All, with snapshots') },
                    ]}
                    onChange={(value) => onChange({ channel: value === 'all' ? 'all' : 'release' })}
                />
                <Select
                    value={filter.major}
                    aria-label={__('Version line')}
                    options={majors.map((value) => ({ value, label: value }))}
                    onChange={(value) => onChange({ major: String(value), search: '' })}
                />
                <div className='relative col-span-2 sm:col-span-1'>
                    <Search
                        aria-hidden
                        className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground'
                    />
                    <TextInput
                        value={filter.search}
                        onChange={(event) => onChange({ search: event.currentTarget.value })}
                        placeholder={__('Find a version')}
                        aria-label={__('Find a version')}
                        className='pl-8'
                    />
                </div>
            </div>
            <Switch
                label={__('Only versions MCJars still supports')}
                checked={filter.supportedOnly}
                onChange={(supportedOnly) => onChange({ supportedOnly })}
            />
        </>
    );
}

function VersionGrid({
    versions,
    selected,
    current,
    onSelect,
}: {
    versions: readonly CoreVersion[];
    selected: string | null;
    current: string | null;
    onSelect: (version: string) => void;
}) {
    return (
        <ul data-motion='stagger' className='grid max-h-48 grid-cols-3 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-5'>
            {versions.slice(0, 60).map((entry) => (
                <li key={entry.id}>
                    <button
                        type='button'
                        onClick={() => onSelect(entry.id)}
                        aria-pressed={selected === entry.id}
                        title={entry.java ? __('Needs Java {{java}}', { java: entry.java }) : undefined}
                        className={cn(
                            'relative h-10 w-full truncate rounded-md border px-2 font-mono text-xs transition-colors sm:h-9',
                            selected === entry.id
                                ? 'border-primary/70 bg-primary/15 text-foreground'
                                : 'border-border bg-background/40 text-muted-foreground hover:border-primary/50 hover:text-foreground',
                            entry.id === current && 'ring-1 ring-success/60'
                        )}
                    >
                        {entry.id}
                    </button>
                </li>
            ))}
        </ul>
    );
}

const buildLabel = (entry: CoreBuild, newest: boolean) =>
    [entry.name, newest && __('newest'), entry.experimental && __('experimental')].filter(Boolean).join(' · ');

function BuildPicker({
    uuid,
    core,
    version,
    build,
    onBuild,
}: {
    uuid: string;
    core: string;
    version: CoreVersion;
    build: number | null;
    onBuild: (build: number | null) => void;
}) {
    const builds = useCoreBuilds(uuid, core, version.id);
    const newest = builds.data?.[0]?.id ?? null;

    // The newest build is picked for each version until another is chosen.
    useEffect(() => onBuild(newest), [newest, onBuild]);

    return (
        <div data-motion='panel' className='rounded-lg border border-border p-3'>
            <p className='mb-2 flex flex-wrap items-center gap-2 text-sm'>
                <span className='font-medium'>{__('Build of {{version}}', { version: version.id })}</span>
                {version.java && (
                    <span className='rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground'>
                        <Coffee aria-hidden className='mr-1 inline size-3' />
                        Java {version.java}
                    </span>
                )}
            </p>
            {builds.isLoading && <Spinner size='small' />}
            {builds.data && (
                <Select
                    value={build ?? ''}
                    aria-label={__('Build to install')}
                    options={builds.data
                        .slice(0, 50)
                        .map((entry, index) => ({ value: entry.id, label: buildLabel(entry, index === 0) }))}
                    onChange={(value) => onBuild(Number(value))}
                />
            )}
            {builds.data
                ?.find((entry) => entry.id === build)
                ?.changes.slice(0, 3)
                .map((change) => (
                    <p key={change} className='mt-1 truncate text-xs text-muted-foreground'>
                        · {change}
                    </p>
                ))}
        </div>
    );
}

function InstallFooter({
    installing,
    ready,
    onCancel,
    onInstall,
}: {
    installing: boolean;
    ready: boolean;
    onCancel: () => void;
    onInstall: () => void;
}) {
    return (
        <Dialog.Footer>
            <Button.Text type='button' disabled={installing} onClick={onCancel}>
                {__('Cancel')}
            </Button.Text>
            <Button type='button' isLoading={installing} disabled={!ready} onClick={onInstall}>
                <Download className='mr-1.5 inline size-4' />
                {__('Install')}
            </Button>
        </Dialog.Footer>
    );
}

/** The versions a filter shows, with the version lines to pick from and the ones to suggest. */
function useVersionChoice(list: readonly CoreVersion[], filter: VersionFilter, gameVersion: string | null) {
    const latestRelease = list.find(isRelease)?.id ?? null;
    const current = gameVersion && list.some((entry) => entry.id === gameVersion) ? gameVersion : null;
    const majors = useMemo(
        () => [
            ...new Set(
                list.filter((entry) => filter.channel === 'all' || isRelease(entry)).map((entry) => majorOf(entry.id))
            ),
        ],
        [list, filter.channel]
    );
    // Until a line is chosen, start where the server is, or at the newest release.
    const fallbackMajor = list.length > 0 ? majorOf(current ?? latestRelease ?? list[0]!.id) : '';
    const effective = { ...filter, major: filter.major || fallbackMajor };

    return { latestRelease, current, majors, effective, shown: list.filter((entry) => matches(entry, effective)) };
}

/** Picking a version and build of one core and installing it; mounted afresh for each core. */
function CoreInstaller({
    uuid,
    core,
    info,
    onBusy,
    onClose,
}: {
    uuid: string;
    core: CoreType;
    info: MinecraftServerInfo;
    onBusy: (busy: boolean) => void;
    onClose: () => void;
}) {
    const queryClient = useQueryClient();
    const state = useServerStatus();
    const versions = useCoreVersions(uuid, core.key);
    const [filter, setFilter] = useState<VersionFilter>({
        channel: 'release',
        supportedOnly: false,
        major: '',
        search: '',
    });
    const [version, setVersion] = useState<string | null>(null);
    const [build, setBuild] = useState<number | null>(null);
    const [installing, setInstalling] = useState(false);
    const [started, setStarted] = useState(false);
    const list = useMemo(() => versions.data ?? [], [versions.data]);
    const { latestRelease, current, majors, effective, shown } = useVersionChoice(list, filter, info.gameVersion);
    const chosen = list.find((entry) => entry.id === version) ?? null;
    const canInstall = state === 'offline';

    const pick = (id: string) => {
        setFilter((value) => ({ ...value, major: majorOf(id) }));
        setVersion(id);
    };

    const install = async () => {
        if (!version || build === null) {
            return;
        }

        setInstalling(true);
        onBusy(true);

        try {
            await installCore(uuid, core.key, version, build);
            setStarted(true);
            await queryClient.invalidateQueries({ queryKey: coreInstallQueryKey(uuid) });
        } catch (error) {
            toast.error(httpErrorToHuman(error));
        } finally {
            setInstalling(false);
            onBusy(false);
        }
    };

    if (started) {
        return <InstallProgress uuid={uuid} onDone={onClose} />;
    }

    return (
        <>
            <VersionSuggestions current={current} latest={latestRelease} onPick={pick} />
            <VersionFilters
                filter={effective}
                majors={majors}
                onChange={(patch) => setFilter((value) => ({ ...value, ...patch }))}
            />

            {versions.isLoading && <Spinner centered />}
            {versions.error && <Alert type='danger'>{httpErrorToHuman(versions.error)}</Alert>}
            {versions.data && shown.length === 0 && (
                <p className='py-4 text-center text-sm text-muted-foreground'>
                    {__('No version matches these filters.')}
                </p>
            )}
            <VersionGrid versions={shown} selected={version} current={current} onSelect={setVersion} />

            {chosen && (
                <BuildPicker
                    key={chosen.id}
                    uuid={uuid}
                    core={core.key}
                    version={chosen}
                    build={build}
                    onBuild={setBuild}
                />
            )}

            {!canInstall && (
                <Alert type='warning'>{__('Stop the server first; a core cannot be replaced while it runs.')}</Alert>
            )}
            <p className='text-xs leading-relaxed text-muted-foreground'>
                {__(
                    'The new jar replaces the one the startup command runs. Worlds, plugins and mods stay; back up first, and keep worlds on the same or a newer version.'
                )}
            </p>
            <InstallFooter
                installing={installing}
                ready={canInstall && version !== null && build !== null}
                onCancel={onClose}
                onInstall={() => void install()}
            />
        </>
    );
}

function CoreDialog({
    uuid,
    core,
    info,
    onClose,
}: {
    uuid: string;
    core: CoreType | null;
    info: MinecraftServerInfo;
    onClose: () => void;
}) {
    const [busy, setBusy] = useState(false);

    return (
        <Dialog open={core !== null} onClose={onClose} title={core?.name} preventExternalClose={busy}>
            {core && (
                <div className='space-y-4'>
                    <div className='flex items-start gap-3'>
                        <CoreIcon core={core} className='size-12' />
                        <div className='min-w-0'>
                            <p className='text-sm leading-relaxed text-muted-foreground'>{core.description}</p>
                            {core.homepage && (
                                <a
                                    href={core.homepage}
                                    target='_blank'
                                    rel='noreferrer'
                                    className='mt-1 inline-flex items-center gap-1 text-xs text-accent hover:underline'
                                >
                                    {__('Project page')}
                                    <ExternalLink aria-hidden className='size-3' />
                                </a>
                            )}
                        </div>
                    </div>
                    <CoreInstaller
                        key={core.key}
                        uuid={uuid}
                        core={core}
                        info={info}
                        onBusy={setBusy}
                        onClose={onClose}
                    />
                </div>
            )}
        </Dialog>
    );
}

function CoreCard({
    core,
    inUse,
    disabled,
    onPick,
}: {
    core: CoreType;
    inUse: boolean;
    disabled: boolean;
    onPick: () => void;
}) {
    return (
        <button
            type='button'
            disabled={disabled}
            onClick={onPick}
            aria-current={inUse ? 'true' : undefined}
            className={cn(
                'flex w-full min-w-0 items-center gap-3 rounded-lg border p-3 text-left transition-[transform,border-color,background-color] duration-150',
                'hover:-translate-y-0.5 hover:border-primary/60 hover:bg-primary/5 active:translate-y-0 disabled:cursor-default disabled:hover:translate-y-0',
                inUse ? 'border-success/60 bg-success/5' : 'border-border bg-background/40'
            )}
        >
            <CoreIcon core={core} />
            <span className='min-w-0 flex-1'>
                <span className='flex items-center gap-1.5'>
                    <span className='truncate text-sm font-semibold text-foreground'>{core.name}</span>
                    {inUse && <CheckCircle2 aria-label={__('In use')} className='size-3.5 shrink-0 text-success' />}
                </span>
                <span className='mt-0.5 flex gap-3 text-xs text-muted-foreground tabular-nums'>
                    <span>{__('{{count}} versions', { count: compact(core.versions) })}</span>
                    <span>{__('{{count}} builds', { count: compact(core.builds) })}</span>
                </span>
            </span>
        </button>
    );
}

function RunningCore({
    core,
    info,
    allowed,
    onChange,
}: {
    core: CoreType | null;
    info: MinecraftServerInfo;
    allowed: boolean;
    onChange: (core: CoreType) => void;
}) {
    return (
        <div className='mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background/40 p-3'>
            {core && <CoreIcon core={core} className='size-11' />}
            <div className='min-w-0 flex-1'>
                <p className='text-xs text-muted-foreground'>{__('Running now')}</p>
                <p className='truncate text-sm font-semibold'>
                    {core?.name ?? info.eggName ?? __('Unknown core')}
                    {info.gameVersion && (
                        <span className='ml-2 font-mono text-muted-foreground'>{info.gameVersion}</span>
                    )}
                </p>
            </div>
            {core && allowed && (
                <Button size='small' onClick={() => onChange(core)} className='h-10 sm:h-9'>
                    {__('Change version')}
                </Button>
            )}
        </div>
    );
}

/** The core the panel installed, or else the one the detected loader is. */
const currentCoreKey = (installed: string | undefined, loader: MinecraftLoader | null) =>
    installed ?? (loader ? CORE_OF.get(loader) : undefined);

/**
 * The server's core and version (pterodactyl-style-zh): every core MCJars offers — Vanilla, Paper,
 * Fabric, Forge, proxies, limbos and more — each version and build, installed into the server.
 */
export default function CoreManager({ info, className }: { info: MinecraftServerInfo; className?: string }) {
    const [canVersion, canCreate, canUpdate, canDelete] = usePermissions([
        'minecraft.version',
        'file.create',
        'file.update',
        'file.delete',
    ]);
    const allowed = canVersion && canCreate && canUpdate && canDelete;
    const types = useCoreTypes(info.uuid, canVersion);
    const install = useCoreInstall(info.uuid, canVersion);
    const [picked, setPicked] = useState<CoreType | null>(null);
    const currentKey = currentCoreKey(types.data?.installed?.type, info.loader);
    const groups = types.data?.groups ?? [];
    const current = groups.flatMap((group) => group.types).find((core) => core.key === currentKey) ?? null;

    return (
        <TitledGreyBox title={__('Server Core')} icon={Layers} className={cn('glass-panel', className)}>
            <RunningCore core={current} info={info} allowed={allowed} onChange={setPicked} />

            {install.data?.status === 'running' && (
                <div className='mb-4'>
                    <InstallProgress uuid={info.uuid} onDone={() => setPicked(null)} />
                </div>
            )}

            {!allowed && (
                <Alert type='info' className='mb-4'>
                    {__(
                        'Installing a core needs the Minecraft version permission and the permissions to create, change and delete files.'
                    )}
                </Alert>
            )}
            {types.isLoading && <Spinner centered />}
            {types.error && <Alert type='danger'>{httpErrorToHuman(types.error)}</Alert>}

            {groups.map((group) => (
                <section key={group.key} className='mb-5 last:mb-0'>
                    <h3 className='mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase'>
                        {groupTitle(group.key)}
                    </h3>
                    <ul data-motion='stagger' className='grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4'>
                        {group.types.map((core) => (
                            <li key={core.key} className='min-w-0'>
                                <CoreCard
                                    core={core}
                                    inUse={core.key === currentKey}
                                    disabled={!allowed}
                                    onPick={() => setPicked(core)}
                                />
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
            <p className='mt-4 text-center text-xs text-muted-foreground'>{__('Versions and builds from MCJars.')}</p>

            <CoreDialog uuid={info.uuid} core={picked} info={info} onClose={() => setPicked(null)} />
        </TitledGreyBox>
    );
}

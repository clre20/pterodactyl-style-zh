import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
    Download,
    ExternalLink,
    FolderOpen,
    Package,
    PackageSearch,
    Puzzle,
    RefreshCw,
    Search,
    Sparkles,
    Trash2,
    Upload,
} from 'lucide-react';
import axios from 'axios';
import { httpErrorToHuman } from '@/api/http';
import {
    addonsQueryKey,
    deleteAddons,
    installAddon,
    toggleAddon,
    useAddonFiles,
    useAddons,
    useAddonSearch,
    useAddonSources,
    type AddonFile,
    type AddonKind,
    type AddonSource,
    type ModrinthVersion,
    type SourceHit,
} from '@/api/server/glass';
import { getFileUploadUrl } from '@/api/server/files/queries';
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
import { loaderLabel, MOD_LOADERS, PLUGIN_LOADERS, type MinecraftLoader } from '@/lib/minecraftTools';
import { notifyHttpError } from '@/plugins/notifications';
import { usePermissions } from '@/plugins/usePermissions';
import type { MinecraftServerInfo } from './useMinecraftServer';

const displayName = (file: AddonFile) => file.name.replace(/\.disabled$/i, '');

/** Letters and digits only, lower case, so "LuckPerms-Bukkit-5.4.jar" and "LuckPerms" can be compared. */
const squash = (text: string) => text.toLowerCase().replaceAll(/[^a-z0-9]/g, '');

/**
 * The folder a plugin keeps its settings in: the one whose name the jar's name starts with, such
 * as plugins/LuckPerms for LuckPerms-Bukkit-5.4.141.jar. The longest match wins.
 */
function settingsFolder(file: AddonFile, folders: readonly string[]): string | null {
    const base = squash(displayName(file).replace(/\.(jar|zip)$/i, ''));
    const matches = folders.filter((folder) => squash(folder).length >= 3 && base.startsWith(squash(folder)));

    return matches.sort((a, b) => squash(b).length - squash(a).length)[0] ?? null;
}

const compact = (value: number) =>
    new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);

const searchIcon = 'pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground';

const sourceName = (source: AddonSource) => (source === 'curseforge' ? 'CurseForge' : 'Modrinth');

/** Turning files on and off, deleting them and uploading new ones, with the file being changed. */
function useAddonActions(uuid: string, kind: AddonKind) {
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);

    const refresh = () => queryClient.invalidateQueries({ queryKey: addonsQueryKey(uuid, kind) });

    const toggle = async (file: AddonFile, next: boolean) => {
        setBusy(file.name);

        try {
            await toggleAddon(uuid, kind, file.name, next);
            await refresh();
        } catch (cause) {
            notifyHttpError(cause, __('Unable to change {{name}}', { name: displayName(file) }));
        } finally {
            setBusy(null);
        }
    };

    const remove = async (file: AddonFile, paths: string[]) => {
        setBusy(file.name);

        try {
            await deleteAddons(uuid, kind, paths);
            await refresh();
            toast.success(__('Deleted {{name}}', { name: displayName(file) }));
        } catch (cause) {
            notifyHttpError(cause, __('Unable to delete {{name}}', { name: displayName(file) }));
        } finally {
            setBusy(null);
        }
    };

    const upload = async (chosen: readonly File[]) => {
        setUploading(true);

        try {
            // Each upload URL is signed for a short time, so every file asks for its own.
            await Promise.all(
                chosen.map(async (file) => {
                    const url = await getFileUploadUrl(uuid);

                    await axios.post(
                        url,
                        { files: file },
                        { headers: { 'Content-Type': 'multipart/form-data' }, params: { directory: `/${kind}` } }
                    );
                })
            );
            toast.success(__('Uploaded {{count}} files', { count: chosen.length }), {
                description: __('Restart the server to load them.'),
            });
            await refresh();
        } catch (cause) {
            notifyHttpError(cause, __('Unable to upload'));
        } finally {
            setUploading(false);
        }
    };

    return { busy, uploading, toggle, remove, upload };
}

function InstalledToolbar({
    filter,
    onFilter,
    fetching,
    onReload,
    canWrite,
    uploading,
    onUpload,
}: {
    filter: string;
    onFilter: (value: string) => void;
    fetching: boolean;
    onReload: () => void;
    canWrite: boolean;
    uploading: boolean;
    onUpload: (files: File[]) => void;
}) {
    const input = useRef<HTMLInputElement>(null);

    return (
        <div className='mb-3 flex flex-wrap items-center gap-2'>
            <div className='relative min-w-48 flex-1'>
                <Search aria-hidden className={searchIcon} />
                <TextInput
                    value={filter}
                    onChange={(event) => onFilter(event.currentTarget.value)}
                    placeholder={__('Find an installed file')}
                    aria-label={__('Find an installed file')}
                    className='pl-8'
                />
            </div>
            <Button.Text
                size='small'
                onClick={onReload}
                aria-label={__('Reload')}
                title={__('Reload')}
                className='h-10 sm:h-9'
            >
                <RefreshCw className={cn('size-4', fetching && 'animate-spin')} />
            </Button.Text>
            {canWrite && (
                <>
                    <input
                        ref={input}
                        type='file'
                        accept='.jar,.zip'
                        multiple
                        hidden
                        onChange={(event) => {
                            const chosen = [...(event.currentTarget.files ?? [])].filter((file) =>
                                /\.(jar|zip)$/i.test(file.name)
                            );

                            event.currentTarget.value = '';
                            if (chosen.length > 0) {
                                onUpload(chosen);
                            }
                        }}
                    />
                    <Button
                        size='small'
                        isLoading={uploading}
                        onClick={() => input.current?.click()}
                        className='h-10 sm:h-9'
                    >
                        <Upload className='mr-1.5 inline size-4' />
                        {__('Upload .jar')}
                    </Button>
                </>
            )}
        </div>
    );
}

function AddonRow({
    file,
    busy,
    canWrite,
    canDelete,
    onToggle,
    onRemove,
}: {
    file: AddonFile;
    busy: boolean;
    canWrite: boolean;
    canDelete: boolean;
    onToggle: (next: boolean) => void;
    onRemove: () => void;
}) {
    return (
        <li className={cn('flex items-center gap-3 bg-background/30 px-3 py-2.5', !file.enabled && 'opacity-60')}>
            <Package aria-hidden className='size-4 shrink-0 text-muted-foreground' />
            <span className='min-w-0 flex-1'>
                <span className='block truncate font-mono text-sm text-foreground'>{displayName(file)}</span>
                <span className='block text-xs text-muted-foreground'>
                    {bytesToString(file.size)}
                    {file.modified && ` · ${new Date(file.modified).toLocaleDateString()}`}
                    {!file.enabled && ` · ${__('Off')}`}
                </span>
            </span>
            {canWrite && (
                <Switch
                    checked={file.enabled}
                    disabled={busy}
                    aria-label={__('Turn {{name}} on or off', { name: displayName(file) })}
                    onChange={onToggle}
                />
            )}
            {canDelete && (
                <button
                    type='button'
                    disabled={busy}
                    onClick={onRemove}
                    aria-label={__('Delete {{name}}', { name: displayName(file) })}
                    className='inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive sm:size-8'
                >
                    <Trash2 className='size-4' />
                </button>
            )}
        </li>
    );
}

/** What deleting removes: a mod leaves its config behind; a plugin's settings folder can go with it. */
function RemoveDialog({
    kind,
    file,
    folders,
    pending,
    onClose,
    onConfirm,
}: {
    kind: AddonKind;
    file: AddonFile | null;
    folders: readonly string[];
    pending: boolean;
    onClose: () => void;
    onConfirm: (file: AddonFile, paths: string[]) => void;
}) {
    const [withSettings, setWithSettings] = useState(false);
    const folder = file && kind === 'plugins' ? settingsFolder(file, folders) : null;

    const close = () => {
        setWithSettings(false);
        onClose();
    };

    return (
        <Dialog.Confirm
            open={file !== null}
            onClose={close}
            title={__('Delete {{name}}?', { name: file ? displayName(file) : '' })}
            confirm={__('Delete')}
            pending={pending}
            onConfirmed={() => {
                if (file) {
                    onConfirm(file, folder && withSettings ? [file.name, folder] : [file.name]);
                }

                setWithSettings(false);
            }}
        >
            {kind === 'mods' && (
                <p>
                    {__(
                        'The mod is removed from the server. Its settings in the config folder stay, so it starts with them if you install it again.'
                    )}
                </p>
            )}
            {kind === 'plugins' && (
                <p>
                    {folder
                        ? __(
                              'The plugin is removed from the server. Its settings and data are in plugins/{{folder}}.',
                              { folder }
                          )
                        : __('The plugin is removed from the server. No settings folder of its own was found.')}
                </p>
            )}
            {folder && (
                <Switch
                    className='mt-4'
                    controlPosition='end'
                    label={__('Also delete plugins/{{folder}}', { folder })}
                    description={__('Removes its settings and saved data too. This cannot be undone.')}
                    checked={withSettings}
                    onChange={setWithSettings}
                />
            )}
        </Dialog.Confirm>
    );
}

function EmptyFolder({ kind, exists }: { kind: AddonKind; exists: boolean }) {
    if (!exists) {
        return (
            <div className='rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground'>
                <FolderOpen aria-hidden className='mx-auto mb-2 size-6' />
                {__(
                    'There is no {{folder}} folder yet. It is created when the server first starts with a loader that uses it, or when you upload a file.',
                    {
                        folder: `/${kind}`,
                    }
                )}
            </div>
        );
    }

    return (
        <p className='rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground'>
            {kind === 'mods' ? __('No mods are installed.') : __('No plugins are installed.')}
        </p>
    );
}

function InstalledList({
    uuid,
    kind,
    canWrite,
    canDelete,
}: {
    uuid: string;
    kind: AddonKind;
    canWrite: boolean;
    canDelete: boolean;
}) {
    const { data, isLoading, error, refetch, isFetching } = useAddons(uuid, kind, true);
    const actions = useAddonActions(uuid, kind);
    const [filter, setFilter] = useState('');
    const [removing, setRemoving] = useState<AddonFile | null>(null);
    const files = data?.files ?? [];
    const needle = filter.trim().toLowerCase();
    const shown = needle ? files.filter((file) => file.name.toLowerCase().includes(needle)) : files;
    const enabled = files.filter((file) => file.enabled).length;

    return (
        <div>
            <InstalledToolbar
                filter={filter}
                onFilter={setFilter}
                fetching={isFetching}
                onReload={() => void refetch()}
                canWrite={canWrite}
                uploading={actions.uploading}
                onUpload={(chosen) => void actions.upload(chosen)}
            />

            {error && <Alert type='danger'>{httpErrorToHuman(error)}</Alert>}
            {isLoading && <Spinner centered />}
            {data && files.length === 0 && <EmptyFolder kind={kind} exists={data.exists} />}
            {files.length > 0 && (
                <>
                    <p className='mb-2 text-xs text-muted-foreground'>
                        {__('{{on}} of {{total}} turned on. Changes apply after a restart.', {
                            on: enabled,
                            total: files.length,
                        })}
                    </p>
                    <ul
                        data-motion='stagger'
                        className='divide-y divide-border overflow-hidden rounded-lg border border-border'
                    >
                        {shown.map((file) => (
                            <AddonRow
                                key={file.name}
                                file={file}
                                busy={actions.busy === file.name}
                                canWrite={canWrite}
                                canDelete={canDelete}
                                onToggle={(next) => void actions.toggle(file, next)}
                                onRemove={() => setRemoving(file)}
                            />
                        ))}
                    </ul>
                </>
            )}

            <RemoveDialog
                kind={kind}
                file={removing}
                folders={data?.folders ?? []}
                pending={actions.busy !== null && actions.busy === removing?.name}
                onClose={() => setRemoving(null)}
                onConfirm={(file, paths) => void actions.remove(file, paths).then(() => setRemoving(null))}
            />
        </div>
    );
}

/** Newest first: "1.21.10" after "1.21.9". */
const byVersionDesc = (a: string, b: string) => b.localeCompare(a, undefined, { numeric: true });

/** "Fabric 1.21.4": the loader and version a file is picked for. */
const targetText = (loader: string, version: string) =>
    [loader ? loaderLabel(loader as MinecraftLoader) : '', version].filter(Boolean).join(' ');

function FileRow({
    entry,
    highlight = false,
    installing,
    onInstall,
}: {
    entry: ModrinthVersion;
    highlight?: boolean;
    installing: string | null;
    onInstall: (entry: ModrinthVersion) => void;
}) {
    return (
        <li
            className={cn(
                'flex items-center gap-3 rounded-lg border px-3 py-2.5',
                highlight ? 'border-success/50 bg-success/5' : 'border-border bg-background/40'
            )}
        >
            <span className='min-w-0 flex-1'>
                <span className='flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground'>
                    <span className='truncate'>{entry.name || entry.number}</span>
                    {entry.type !== 'release' && (
                        <span className='rounded-sm bg-warning/15 px-1.5 text-xs text-warning'>{entry.type}</span>
                    )}
                </span>
                <span className='block truncate text-xs text-muted-foreground'>
                    {entry.game_versions.slice(-4).join(', ') || __('Any version')}
                    {entry.loaders.length > 0 && ` · ${entry.loaders.join(', ')}`} · {bytesToString(entry.file.size)}
                </span>
            </span>
            <Button
                size='small'
                isLoading={installing === entry.id}
                disabled={installing !== null}
                onClick={() => onInstall(entry)}
                className='h-10 shrink-0 sm:h-9'
            >
                <Download className='mr-1 inline size-4' />
                {__('Install')}
            </Button>
        </li>
    );
}

interface FileFilter {
    gameVersion: string | null;
    loader: string | null;
    channel: 'release' | 'all';
}

function FileFilters({
    filter,
    gameVersions,
    loaders,
    onChange,
}: {
    filter: { gameVersion: string; loader: string; channel: 'release' | 'all' };
    gameVersions: readonly string[];
    loaders: readonly string[];
    onChange: (patch: Partial<FileFilter>) => void;
}) {
    return (
        <div className='mb-2 grid grid-cols-3 gap-2'>
            <Select
                value={filter.gameVersion}
                aria-label={__('Game version')}
                options={[
                    { value: '', label: __('Any version') },
                    ...gameVersions.map((value) => ({ value, label: value })),
                ]}
                onChange={(value) => onChange({ gameVersion: String(value) })}
            />
            <Select
                value={filter.loader}
                aria-label={__('Loader')}
                options={[{ value: '', label: __('Any loader') }, ...loaders.map((value) => ({ value, label: value }))]}
                onChange={(value) => onChange({ loader: String(value) })}
            />
            <Select
                value={filter.channel}
                aria-label={__('Channel')}
                options={[
                    { value: 'release', label: __('Releases') },
                    { value: 'all', label: __('With betas') },
                ]}
                onChange={(value) => onChange({ channel: value === 'all' ? 'all' : 'release' })}
            />
        </div>
    );
}

/** The newest release that fits the server exactly is the one to install. */
const suggestedFile = (list: readonly ModrinthVersion[], loader: string, version: string) =>
    list.find(
        (entry) =>
            entry.type === 'release' &&
            (!version || entry.game_versions.includes(version)) &&
            (!loader || entry.loaders.length === 0 || entry.loaders.includes(loader))
    ) ?? null;

function Suggestion({
    suggested,
    loader,
    version,
    installing,
    onInstall,
}: {
    suggested: ModrinthVersion | null;
    loader: string;
    version: string;
    installing: string | null;
    onInstall: (entry: ModrinthVersion) => void;
}) {
    const target = targetText(loader, version);

    if (!suggested) {
        return target ? (
            <Alert type='warning' className='mb-4'>
                {__('No release of this project fits {{what}}. Pick another file below only if you know it works.', {
                    what: target,
                })}
            </Alert>
        ) : null;
    }

    return (
        <div data-motion='panel' className='mb-4'>
            <p className='mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-success'>
                <Sparkles aria-hidden className='size-3.5' />
                {target ? __('Suggested for {{what}}', { what: target }) : __('Suggested: the newest release')}
            </p>
            <ul>
                <FileRow entry={suggested} highlight installing={installing} onInstall={onInstall} />
            </ul>
        </div>
    );
}

/** A project's files: the one suggested for this server, and the others filtered by version and loader. */
function ProjectFiles({
    list,
    loader,
    version,
    installing,
    onInstall,
}: {
    list: readonly ModrinthVersion[];
    loader: string;
    version: string;
    installing: string | null;
    onInstall: (entry: ModrinthVersion) => void;
}) {
    const [filter, setFilter] = useState<FileFilter>({ gameVersion: null, loader: null, channel: 'release' });
    const [more, setMore] = useState(false);
    const gameVersions = useMemo(
        () => [...new Set(list.flatMap((entry) => entry.game_versions))].sort(byVersionDesc),
        [list]
    );
    const loaders = useMemo(() => [...new Set(list.flatMap((entry) => entry.loaders))].sort(), [list]);
    // Until chosen, the filters start from what the server runs when the project has files for it.
    const effective = {
        gameVersion: filter.gameVersion ?? (gameVersions.includes(version) ? version : ''),
        loader: filter.loader ?? (loaders.includes(loader) ? loader : ''),
        channel: filter.channel,
    };
    const suggested = suggestedFile(list, loader, version);
    const rest = list.filter(
        (entry) =>
            entry.id !== suggested?.id &&
            (effective.gameVersion === '' || entry.game_versions.includes(effective.gameVersion)) &&
            (effective.loader === '' || entry.loaders.includes(effective.loader)) &&
            (effective.channel === 'all' || entry.type === 'release')
    );
    const shown = more ? rest : rest.slice(0, 6);

    return (
        <>
            <Suggestion
                suggested={suggested}
                loader={loader}
                version={version}
                installing={installing}
                onInstall={onInstall}
            />
            <p className='mb-1.5 text-xs font-semibold text-muted-foreground'>{__('Other files')}</p>
            <FileFilters
                filter={effective}
                gameVersions={gameVersions}
                loaders={loaders}
                onChange={(patch) => setFilter((value) => ({ ...value, ...patch }))}
            />
            {rest.length === 0 ? (
                <p className='py-3 text-center text-sm text-muted-foreground'>
                    {__('No other file matches these filters.')}
                </p>
            ) : (
                <ul data-motion='stagger' className='max-h-72 space-y-1.5 overflow-y-auto'>
                    {shown.map((entry) => (
                        <FileRow key={entry.id} entry={entry} installing={installing} onInstall={onInstall} />
                    ))}
                </ul>
            )}
            {!more && rest.length > shown.length && (
                <button
                    type='button'
                    onClick={() => setMore(true)}
                    className='mt-2 w-full text-center text-xs text-accent hover:underline'
                >
                    {__('Show {{count}} more', { count: rest.length - shown.length })}
                </button>
            )}
        </>
    );
}

function ProjectHeader({ hit, kind, source }: { hit: SourceHit; kind: AddonKind; source: AddonSource }) {
    const page = hit.url ?? `https://modrinth.com/${kind === 'mods' ? 'mod' : 'plugin'}/${hit.slug}`;

    return (
        <>
            <p className='mb-2 text-sm leading-relaxed text-muted-foreground'>{hit.description}</p>
            <a
                href={page}
                target='_blank'
                rel='noreferrer'
                className='mb-4 inline-flex items-center gap-1 text-xs text-accent hover:underline'
            >
                {source === 'curseforge' ? __('Open on CurseForge') : __('Open on Modrinth')}
                <ExternalLink aria-hidden className='size-3' />
            </a>
        </>
    );
}

function InstallDialog({
    uuid,
    kind,
    source,
    hit,
    loader,
    version,
    onClose,
}: {
    uuid: string;
    kind: AddonKind;
    source: AddonSource;
    hit: SourceHit | null;
    loader: string;
    version: string;
    onClose: () => void;
}) {
    const queryClient = useQueryClient();
    const files = useAddonFiles(uuid, source, hit?.id ?? null);
    const [installing, setInstalling] = useState<string | null>(null);
    const list = files.data ?? [];

    const install = async (entry: ModrinthVersion) => {
        const name = hit?.title ?? entry.file.name;

        setInstalling(entry.id);

        try {
            await installAddon(uuid, kind, entry.file.url, entry.file.name);
            await queryClient.invalidateQueries({ queryKey: addonsQueryKey(uuid, kind) });
            toast.success(__('Installed {{name}}', { name }), { description: __('Restart the server to load it.') });
            onClose();
        } catch (cause) {
            notifyHttpError(cause, __('Unable to install {{name}}', { name }));
        } finally {
            setInstalling(null);
        }
    };

    return (
        <Dialog open={hit !== null} onClose={onClose} title={hit?.title}>
            {hit && (
                <>
                    <ProjectHeader hit={hit} kind={kind} source={source} />

                    {files.isLoading && <Spinner centered />}
                    {files.error && <Alert type='danger'>{httpErrorToHuman(files.error)}</Alert>}
                    {files.data && list.length === 0 && (
                        <Alert type='warning'>{__('This project has no files that can be installed from here.')}</Alert>
                    )}
                    {list.length > 0 && (
                        <ProjectFiles
                            key={hit.id}
                            list={list}
                            loader={loader}
                            version={version}
                            installing={installing}
                            onInstall={(entry) => void install(entry)}
                        />
                    )}
                </>
            )}
        </Dialog>
    );
}

function SourceTabs({
    sources,
    source,
    onSource,
}: {
    sources: readonly AddonSource[];
    source: AddonSource;
    onSource: (source: AddonSource) => void;
}) {
    if (sources.length < 2) {
        return null;
    }

    return (
        <div
            role='tablist'
            aria-label={__('Source')}
            className='mb-3 inline-flex rounded-lg border border-border p-0.5'
        >
            {sources.map((value) => (
                <button
                    key={value}
                    type='button'
                    role='tab'
                    aria-selected={source === value}
                    onClick={() => onSource(value)}
                    className={cn(
                        'h-9 rounded-md px-4 text-sm transition-colors',
                        source === value
                            ? 'bg-primary/20 text-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                    )}
                >
                    {sourceName(value)}
                </button>
            ))}
        </div>
    );
}

function HitCard({ hit, onPick }: { hit: SourceHit; onPick: () => void }) {
    return (
        <button
            type='button'
            onClick={onPick}
            className='flex h-full w-full min-w-0 items-start gap-3 rounded-lg border border-border bg-background/40 p-3 text-left transition-[transform,border-color,background-color] duration-150 hover:-translate-y-0.5 hover:border-primary/60 hover:bg-primary/10 active:translate-y-0'
        >
            {hit.icon ? (
                <img
                    src={hit.icon}
                    alt=''
                    loading='lazy'
                    decoding='async'
                    className='size-11 shrink-0 rounded-md bg-muted object-cover'
                />
            ) : (
                <span className='grid size-11 shrink-0 place-items-center rounded-md bg-muted'>
                    <Puzzle aria-hidden className='size-5 text-muted-foreground' />
                </span>
            )}
            <span className='min-w-0 flex-1'>
                <span className='block truncate text-sm font-semibold text-foreground'>{hit.title}</span>
                <span className='mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground'>
                    {hit.description}
                </span>
                <span className='mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground'>
                    <span>
                        <Download aria-hidden className='mr-0.5 inline size-3' />
                        {compact(hit.downloads)}
                    </span>
                    <span>{hit.author}</span>
                    {hit.versions[0] && <span>{hit.versions[0]}</span>}
                </span>
            </span>
        </button>
    );
}

const PAGE_SIZE = 20;

function Pager({ offset, total, onOffset }: { offset: number; total: number; onOffset: (offset: number) => void }) {
    if (total <= PAGE_SIZE) {
        return null;
    }

    return (
        <div className='mt-3 flex items-center justify-center gap-3 text-sm'>
            <Button.Text size='small' disabled={offset === 0} onClick={() => onOffset(Math.max(0, offset - PAGE_SIZE))}>
                {__('Previous')}
            </Button.Text>
            <span className='text-muted-foreground tabular-nums'>
                {offset / PAGE_SIZE + 1} / {Math.ceil(total / PAGE_SIZE)}
            </span>
            <Button.Text
                size='small'
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => onOffset(offset + PAGE_SIZE)}
            >
                {__('Next')}
            </Button.Text>
        </div>
    );
}

/** The words typed into the search box, once typing pauses. */
function useSettledText(typed: string, onSettle: () => void) {
    const [settled, setSettled] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => {
            setSettled(typed.trim());
            onSettle();
        }, 350);

        return () => clearTimeout(timer);
        // `onSettle` only resets the page.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [typed]);

    return settled;
}

function SearchBar({
    kind,
    source,
    typed,
    onTyped,
    loader,
    loaders,
    onLoader,
    version,
    onVersion,
}: {
    kind: AddonKind;
    source: AddonSource;
    typed: string;
    onTyped: (value: string) => void;
    loader: string;
    loaders: readonly MinecraftLoader[];
    onLoader: (value: string) => void;
    version: string;
    onVersion: (value: string) => void;
}) {
    const options = useMemo(() => loaders.map((value) => ({ value, label: loaderLabel(value) })), [loaders]);
    const placeholder =
        kind === 'mods'
            ? __('Search mods on {{source}}', { source: sourceName(source) })
            : __('Search plugins on {{source}}', { source: sourceName(source) });

    return (
        <div className='mb-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_8rem]'>
            <div className='relative'>
                <Search aria-hidden className={searchIcon} />
                <TextInput
                    value={typed}
                    onChange={(event) => onTyped(event.currentTarget.value)}
                    placeholder={placeholder}
                    aria-label={__('Search')}
                    className='pl-8'
                />
            </div>
            <Select
                value={loader}
                aria-label={__('Loader')}
                options={options}
                onChange={(value) => onLoader(String(value))}
            />
            <TextInput
                value={version}
                onChange={(event) => onVersion(event.currentTarget.value.trim())}
                placeholder={__('Game version')}
                aria-label={__('Game version')}
            />
        </div>
    );
}

/** The loaders a kind of add-on is searched by, the server's own among them, and the one to start from otherwise. */
const loaderChoice = (kind: AddonKind, server: MinecraftLoader | null) => {
    const loaders = kind === 'mods' ? MOD_LOADERS : PLUGIN_LOADERS;

    return {
        loaders,
        serverLoader: server && loaders.includes(server) ? server : '',
        fallback: kind === 'mods' ? 'fabric' : 'paper',
    };
};

function SearchResults({
    search,
    source,
    offset,
    onOffset,
    onPick,
}: {
    search: ReturnType<typeof useAddonSearch>;
    source: AddonSource;
    offset: number;
    onOffset: (offset: number) => void;
    onPick: (hit: SourceHit) => void;
}) {
    return (
        <>
            {search.error && <Alert type='danger'>{httpErrorToHuman(search.error)}</Alert>}
            {search.isLoading && <Spinner centered />}
            {search.data?.hits.length === 0 && (
                <p className='py-8 text-center text-sm text-muted-foreground'>
                    {__('Nothing found. Try another word, or clear the game version.')}
                </p>
            )}
            <ul
                data-motion='stagger'
                className={cn('grid grid-cols-1 gap-2 md:grid-cols-2', search.isFetching && 'opacity-70')}
            >
                {search.data?.hits.map((hit) => (
                    <li key={hit.id} className='min-w-0'>
                        <HitCard hit={hit} onPick={() => onPick(hit)} />
                    </li>
                ))}
            </ul>
            <Pager offset={offset} total={search.data?.total ?? 0} onOffset={onOffset} />
            <p className='mt-3 text-center text-xs text-muted-foreground'>
                {source === 'curseforge' ? __('Results from CurseForge.') : __('Results from Modrinth.')}
            </p>
        </>
    );
}

function SourceBrowser({
    uuid,
    kind,
    sources,
    defaultLoader,
    defaultVersion,
}: {
    uuid: string;
    kind: AddonKind;
    sources: readonly AddonSource[];
    defaultLoader: MinecraftLoader | null;
    defaultVersion: string | null;
}) {
    const { loaders, serverLoader, fallback } = loaderChoice(kind, defaultLoader);
    const [source, setSource] = useState<AddonSource>('modrinth');
    const [loader, setLoader] = useState<string>(serverLoader || fallback);
    const [version, setVersion] = useState<string | null>(null);
    const [typed, setTyped] = useState('');
    const [offset, setOffset] = useState(0);
    const [picked, setPicked] = useState<SourceHit | null>(null);
    const query = useSettledText(typed, () => setOffset(0));
    // The server's version fills the filter until it is changed.
    const gameVersion = version ?? defaultVersion ?? '';
    const search = useAddonSearch(uuid, source, { kind, query, loader, version: gameVersion, offset }, true);
    const forServer = targetText(defaultLoader ?? '', defaultVersion ?? '');

    return (
        <div>
            <SourceTabs
                sources={sources}
                source={source}
                onSource={(value) => {
                    setSource(value);
                    setOffset(0);
                }}
            />
            <SearchBar
                kind={kind}
                source={source}
                typed={typed}
                onTyped={setTyped}
                loader={loader}
                loaders={loaders}
                onLoader={(value) => {
                    setLoader(value);
                    setOffset(0);
                }}
                version={gameVersion}
                onVersion={(value) => {
                    setVersion(value);
                    setOffset(0);
                }}
            />
            {forServer && (
                <p className='mb-3 text-xs text-muted-foreground'>
                    {__('Filtered for this server: {{what}}. Change the filters to look further.', { what: forServer })}
                </p>
            )}

            <SearchResults search={search} source={source} offset={offset} onOffset={setOffset} onPick={setPicked} />

            <InstallDialog
                uuid={uuid}
                kind={kind}
                source={source}
                hit={picked}
                loader={serverLoader}
                version={defaultVersion ?? ''}
                onClose={() => setPicked(null)}
            />
        </div>
    );
}

/** What the server runs, and a warning when it loads the other kind of add-on. */
function LoaderNote({ info, kind }: { info: MinecraftServerInfo; kind: AddonKind }) {
    if (!info.loader) {
        return null;
    }

    return (
        <p className='mb-3 text-xs text-muted-foreground'>
            {__('This server runs {{loader}}{{version}}.', {
                loader: loaderLabel(info.loader),
                version: info.gameVersion ? ` ${info.gameVersion}` : '',
            })}
            {info.kind && info.kind !== kind && (
                <span className='text-warning'>
                    {' '}
                    {info.kind === 'mods' ? __('It loads mods, not plugins.') : __('It loads plugins, not mods.')}
                </span>
            )}
        </p>
    );
}

const tabClass = (active: boolean) =>
    cn(
        'inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm transition-colors sm:h-9',
        active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
    );

/**
 * The server's mods or plugins (pterodactyl-style-zh): the files installed, turning them on and off,
 * uploading or deleting them, and finding new ones on Modrinth or CurseForge.
 */
export default function AddonsManager({ info, className }: { info: MinecraftServerInfo; className?: string }) {
    const [canRead, canWrite, canCreate, canDelete, canAddons] = usePermissions([
        'file.read-content',
        'file.update',
        'file.create',
        'file.delete',
        'minecraft.addons',
    ]);
    const [chosenKind, setKind] = useState<AddonKind | null>(null);
    const sources = useAddonSources(info.uuid, canRead && canAddons).data ?? ['modrinth'];
    const [view, setView] = useState<'installed' | 'browse'>('installed');
    // What the server loads, until another kind is picked.
    const kind = chosenKind ?? info.kind ?? 'plugins';

    if (!canRead || !canAddons) {
        return <Alert type='warning'>{__('You do not have permission to manage the mods and plugins.')}</Alert>;
    }

    const browsing = view === 'browse' && canCreate;

    return (
        <TitledGreyBox
            title={kind === 'mods' ? __('Mods') : __('Plugins')}
            icon={kind === 'mods' ? Package : Puzzle}
            className={cn('glass-panel', className)}
            actions={
                <div role='group' className='flex gap-1'>
                    {(['plugins', 'mods'] as const).map((value) => (
                        <Button.Text
                            key={value}
                            size='xsmall'
                            aria-pressed={kind === value}
                            isSecondary={kind !== value}
                            onClick={() => setKind(value)}
                        >
                            {value === 'mods' ? __('Mods') : __('Plugins')}
                        </Button.Text>
                    ))}
                </div>
            }
        >
            <LoaderNote info={info} kind={kind} />
            <div role='tablist' className='mb-4 flex gap-1 border-b border-border pb-2'>
                <button
                    type='button'
                    role='tab'
                    aria-selected={!browsing}
                    onClick={() => setView('installed')}
                    className={tabClass(!browsing)}
                >
                    <Package aria-hidden className='size-4' />
                    {__('Installed')}
                </button>
                {canCreate && (
                    <button
                        type='button'
                        role='tab'
                        aria-selected={browsing}
                        onClick={() => setView('browse')}
                        className={tabClass(browsing)}
                    >
                        <PackageSearch aria-hidden className='size-4' />
                        {__('Find more')}
                    </button>
                )}
            </div>
            {browsing ? (
                <SourceBrowser
                    key={kind}
                    uuid={info.uuid}
                    kind={kind}
                    sources={sources}
                    defaultLoader={info.loader}
                    defaultVersion={info.gameVersion}
                />
            ) : (
                <InstalledList key={kind} uuid={info.uuid} kind={kind} canWrite={canWrite} canDelete={canDelete} />
            )}
        </TitledGreyBox>
    );
}

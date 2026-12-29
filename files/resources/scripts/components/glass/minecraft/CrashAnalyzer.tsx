import { useMemo, useState } from 'react';
import {
    AlertOctagon,
    AlertTriangle,
    CheckCircle2,
    ClipboardPaste,
    FileWarning,
    Info,
    RefreshCw,
    ScrollText,
    SearchCheck,
    SquareTerminal,
    type LucideIcon,
} from 'lucide-react';
import { httpErrorToHuman } from '@/api/http';
import { useMinecraftLog, useMinecraftLogs, type MinecraftLogFile } from '@/api/server/glass';
import Button from '@/components/elements/Button';
import Spinner from '@/components/elements/Spinner';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { Alert } from '@/components/elements/alert';
import { TextArea } from '@/components/form/controls';
import { consoleLog } from '@/components/client-tools/console/consoleLog';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { bytesToString } from '@/lib/formatters';
import { analyzeCrash, loaderLabel, type CrashFinding, type FindingSeverity } from '@/lib/minecraftTools';
import { usePermissions } from '@/plugins/usePermissions';

type Source = { kind: 'file'; file: MinecraftLogFile } | { kind: 'console' } | { kind: 'paste' };

const severityStyle = {
    critical: { icon: AlertOctagon, className: 'border-destructive/50 bg-destructive/5', tone: 'text-destructive' },
    warning: { icon: AlertTriangle, className: 'border-warning/50 bg-warning/5', tone: 'text-warning' },
    info: { icon: Info, className: 'border-accent/40 bg-accent/5', tone: 'text-accent' },
} satisfies Record<FindingSeverity, { icon: typeof Info; className: string; tone: string }>;

const severityLabel = (severity: FindingSeverity) =>
    ({ critical: __('Cause'), warning: __('Problem'), info: __('Note') })[severity];

function Finding({ finding }: { finding: CrashFinding }) {
    const style = severityStyle[finding.severity];
    const Icon = style.icon;

    return (
        <li className={cn('rounded-xl border p-4', style.className)}>
            <div className='flex items-start gap-3'>
                <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0', style.tone)} />
                <div className='min-w-0 flex-1'>
                    <p className='flex flex-wrap items-center gap-2'>
                        <span
                            className={cn(
                                'rounded-sm px-1.5 py-0.5 text-xs font-medium',
                                style.tone,
                                'bg-background/60'
                            )}
                        >
                            {severityLabel(finding.severity)}
                        </span>
                        <span className='text-sm font-semibold text-foreground'>{finding.title}</span>
                    </p>
                    <p className='mt-1.5 text-sm leading-relaxed break-words text-foreground/90'>
                        {finding.explanation}
                    </p>
                    {finding.suspects.length > 0 && (
                        <p className='mt-2 flex flex-wrap items-center gap-1.5 text-xs'>
                            <span className='text-muted-foreground'>{__('Involved:')}</span>
                            {finding.suspects.map((suspect) => (
                                <code
                                    key={suspect}
                                    className='rounded-sm bg-background/70 px-1.5 py-0.5 font-mono text-foreground'
                                >
                                    {suspect}
                                </code>
                            ))}
                        </p>
                    )}
                    {finding.fixes.length > 0 && (
                        <>
                            <p className='mt-3 text-xs font-semibold text-muted-foreground'>{__('How to fix it')}</p>
                            <ol className='mt-1 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-foreground/90'>
                                {finding.fixes.map((fix) => (
                                    <li key={fix}>{fix}</li>
                                ))}
                            </ol>
                        </>
                    )}
                    <details className='mt-3'>
                        <summary className='cursor-pointer text-xs text-muted-foreground hover:text-foreground'>
                            {__('Show the log lines ({{count}})', { count: finding.evidence.length })}
                        </summary>
                        <pre className='mt-2 max-h-56 overflow-auto rounded-md bg-terminal p-2 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-terminal-foreground'>
                            {finding.evidence
                                .map((line) => `${String(line.line).padStart(5)} │ ${line.text}`)
                                .join('\n')}
                        </pre>
                    </details>
                </div>
            </div>
        </li>
    );
}

function Report({ text, label }: { text: string; label: string }) {
    const analysis = useMemo(() => analyzeCrash(text), [text]);
    const { facts } = analysis;

    return (
        <div data-motion='panel'>
            <div className='mb-4 flex flex-wrap gap-2 text-xs'>
                <span className='rounded-full bg-muted px-2.5 py-1 text-muted-foreground'>{label}</span>
                <span className='rounded-full bg-muted px-2.5 py-1 text-muted-foreground'>
                    {__('{{count}} lines', { count: facts.lines.toLocaleString() })}
                </span>
                {facts.gameVersion && (
                    <span className='rounded-full bg-muted px-2.5 py-1'>Minecraft {facts.gameVersion}</span>
                )}
                {facts.loader && <span className='rounded-full bg-muted px-2.5 py-1'>{loaderLabel(facts.loader)}</span>}
                {facts.java && <span className='rounded-full bg-muted px-2.5 py-1'>Java {facts.java}</span>}
            </div>
            {facts.description && (
                <p className='mb-3 text-sm'>
                    <span className='text-muted-foreground'>{__('Crash description:')}</span>{' '}
                    <span className='font-mono'>{facts.description}</span>
                </p>
            )}
            {analysis.findings.length === 0 ? (
                <div className='flex items-start gap-3 rounded-xl border border-success/40 bg-success/5 p-4'>
                    <CheckCircle2 aria-hidden className='mt-0.5 size-5 shrink-0 text-success' />
                    <div>
                        <p className='text-sm font-semibold'>{__('No known problem was found')}</p>
                        <p className='mt-1 text-sm leading-relaxed text-muted-foreground'>
                            {__(
                                'Nothing in this log matches a known cause. If the server still fails, look at the last lines before it stopped.'
                            )}
                        </p>
                    </div>
                </div>
            ) : (
                <ul data-motion='stagger' className='space-y-3'>
                    {analysis.findings.map((finding) => (
                        <Finding key={finding.id} finding={finding} />
                    ))}
                </ul>
            )}
        </div>
    );
}

function FileReport({ uuid, file }: { uuid: string; file: MinecraftLogFile }) {
    const content = useMinecraftLog(uuid, file.path);

    if (content.error) {
        return <Alert type='danger'>{httpErrorToHuman(content.error)}</Alert>;
    }

    if (content.data === undefined) {
        return <Spinner centered />;
    }

    return <Report text={content.data} label={file.name} />;
}

function FileButton({ file, selected, onSelect }: { file: MinecraftLogFile; selected: boolean; onSelect: () => void }) {
    const Icon = file.folder === 'crash-reports' ? FileWarning : ScrollText;

    return (
        <li>
            <button
                type='button'
                onClick={onSelect}
                aria-current={selected ? 'true' : undefined}
                className={cn(
                    'flex w-full min-w-0 items-center gap-2 rounded-md px-2.5 py-2 text-left transition-colors',
                    selected
                        ? 'bg-primary/15 text-foreground'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
            >
                <Icon
                    aria-hidden
                    className={cn('size-4 shrink-0', file.folder === 'crash-reports' && 'text-destructive')}
                />
                <span className='min-w-0 flex-1'>
                    <span className='block truncate font-mono text-xs'>{file.name}</span>
                    <span className='block text-xs text-muted-foreground'>
                        {file.modified ? new Date(file.modified).toLocaleString() : ''} · {bytesToString(file.size)}
                    </span>
                </span>
            </button>
        </li>
    );
}

function SourceButton({
    active,
    icon: Icon,
    label,
    onClick,
}: {
    active: boolean;
    icon: LucideIcon;
    label: string;
    onClick: () => void;
}) {
    return (
        <button
            type='button'
            onClick={onClick}
            className={cn(
                'flex items-center gap-2 rounded-md border px-3 py-2.5 text-left text-sm transition-colors',
                active ? 'border-primary/60 bg-primary/15' : 'border-border hover:border-primary/60'
            )}
        >
            <Icon aria-hidden className='size-4 shrink-0' />
            {label}
        </button>
    );
}

/** The crash reports and logs on the server, newest first. */
function FileList({
    crashes,
    logs,
    active,
    onSelect,
}: {
    crashes: readonly MinecraftLogFile[];
    logs: readonly MinecraftLogFile[];
    active: Source | null;
    onSelect: (file: MinecraftLogFile) => void;
}) {
    const item = (file: MinecraftLogFile) => (
        <FileButton
            key={file.path}
            file={file}
            selected={active?.kind === 'file' && active.file.path === file.path}
            onSelect={() => onSelect(file)}
        />
    );

    return (
        <div className='max-h-[26rem] overflow-y-auto rounded-lg border border-border p-1.5'>
            <p className='px-2 pt-1 pb-1.5 text-xs font-semibold text-muted-foreground'>
                {__('Crash reports')} · {crashes.length}
            </p>
            {crashes.length === 0 ? (
                <p className='px-2 pb-2 text-xs text-muted-foreground'>{__('No crash reports. Good news!')}</p>
            ) : (
                <ul>{crashes.map(item)}</ul>
            )}
            <p className='mt-1 border-t border-border px-2 pt-2 pb-1.5 text-xs font-semibold text-muted-foreground'>
                {__('Logs')} · {logs.length}
            </p>
            <ul>{logs.map(item)}</ul>
        </div>
    );
}

function PasteReport() {
    const [pasted, setPasted] = useState('');

    return (
        <>
            <TextArea
                value={pasted}
                rows={8}
                spellCheck={false}
                onChange={(event) => setPasted(event.currentTarget.value)}
                placeholder={__('Paste a crash report or a log here…')}
                aria-label={__('Paste a log')}
                className='mb-4 w-full resize-y font-mono text-xs'
            />
            {pasted.trim() && <Report text={pasted} label={__('Pasted text')} />}
        </>
    );
}

function SourceReport({ uuid, source, consoleText }: { uuid: string; source: Source | null; consoleText: string }) {
    if (!source) {
        return (
            <p className='rounded-xl border border-dashed border-border px-4 py-12 text-center text-sm text-muted-foreground'>
                {__('Pick something to analyse on the left.')}
            </p>
        );
    }

    if (source.kind === 'file') {
        return <FileReport key={source.file.path} uuid={uuid} file={source.file} />;
    }

    if (source.kind === 'paste') {
        return <PasteReport />;
    }

    return consoleText ? (
        <Report text={consoleText} label={__('Current console')} />
    ) : (
        <Alert type='info'>
            {__('The console has no output yet. Open the Console page once so its output is collected.')}
        </Alert>
    );
}

/**
 * Crash analysis (pterodactyl-style-zh): reads a crash report, a log or the live console, finds the
 * usual causes — Java version, memory, missing or clashing mods, ports, a frozen tick — and says how
 * to fix each.
 */
export default function CrashAnalyzer({ uuid, className }: { uuid: string; className?: string }) {
    const [canReadFiles, canCrash] = usePermissions(['file.read-content', 'minecraft.crash']);
    const canRead = canReadFiles && canCrash;
    const files = useMinecraftLogs(uuid, canRead);
    const [source, setSource] = useState<Source | null>(null);
    const [consoleText, setConsoleText] = useState('');
    const list = files.data ?? [];
    const crashes = list.filter((file) => file.folder === 'crash-reports');
    const logs = list.filter((file) => file.folder === 'logs');
    const active = source ?? (crashes[0] ? { kind: 'file' as const, file: crashes[0] } : null);

    return (
        <TitledGreyBox
            title={__('Crash Analysis')}
            icon={SearchCheck}
            className={cn('glass-panel', className)}
            actions={
                <Button.Text
                    size='xsmall'
                    onClick={() => void files.refetch()}
                    aria-label={__('Reload')}
                    title={__('Reload')}
                >
                    <RefreshCw className={cn('size-3.5', files.isFetching && 'animate-spin')} />
                </Button.Text>
            }
        >
            <p className='mb-4 text-sm leading-relaxed text-muted-foreground'>
                {__(
                    'Pick a crash report or log. The panel reads it and explains the likely cause and the fix, in plain words.'
                )}
            </p>
            <div className='grid grid-cols-1 gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]'>
                <aside className='min-w-0 space-y-3'>
                    <div className='grid grid-cols-2 gap-1.5 lg:grid-cols-1'>
                        <SourceButton
                            active={active?.kind === 'console'}
                            icon={SquareTerminal}
                            label={__('Current console')}
                            onClick={() => {
                                setConsoleText(consoleLog.lines().join('\n'));
                                setSource({ kind: 'console' });
                            }}
                        />
                        <SourceButton
                            active={active?.kind === 'paste'}
                            icon={ClipboardPaste}
                            label={__('Paste a log')}
                            onClick={() => setSource({ kind: 'paste' })}
                        />
                    </div>
                    {!canRead && (
                        <Alert type='info'>{__("Reading the server's logs needs the permission to read files.")}</Alert>
                    )}
                    {files.isLoading && <Spinner centered size='small' />}
                    {files.error && <Alert type='danger'>{httpErrorToHuman(files.error)}</Alert>}
                    {files.data && (
                        <FileList
                            crashes={crashes}
                            logs={logs}
                            active={active}
                            onSelect={(file) => setSource({ kind: 'file', file })}
                        />
                    )}
                </aside>
                <section className='min-w-0'>
                    <SourceReport uuid={uuid} source={active} consoleText={consoleText} />
                </section>
            </div>
        </TitledGreyBox>
    );
}

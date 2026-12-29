/* oxlint-disable rules/design-tokens -- the preview draws Minecraft's own server list: its colours, pixel sizes
   and shadows are the game's, which must look the same whatever the panel's theme. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import axios from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bold, Eraser, ImageUp, Italic, RotateCw, Sparkles, Strikethrough, Underline, Wand2 } from 'lucide-react';
import http from '@/api/http';
import { getFileUploadUrl } from '@/api/server/files/queries';
import { useCurrentServer } from '@/api/server/queries';
import Button from '@/components/elements/Button';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { Alert } from '@/components/elements/alert';
import { TextArea } from '@/components/form/controls';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { stableKeys } from '@/lib/stableKeys';
import { applyProperties, parseProperties } from '@/lib/minecraft';
import { notifyHttpError } from '@/plugins/notifications';
import {
    decodePropertyValue,
    encodePropertyValue,
    MOTD_COLORS,
    parseMotd,
    stripMotd,
    type MotdSegment,
} from '@/lib/minecraftTools';
import type { MinecraftPageModel } from '@/views/server/minecraft';

/** The game shows two lines of about 45 characters; more is cut off. */
const LINE_WIDTH = 45;

const colorName = (name: string) =>
    ({
        black: __('Black'),
        dark_blue: __('Dark blue'),
        dark_green: __('Dark green'),
        dark_aqua: __('Dark aqua'),
        dark_red: __('Dark red'),
        dark_purple: __('Dark purple'),
        gold: __('Gold'),
        gray: __('Grey'),
        dark_gray: __('Dark grey'),
        blue: __('Blue'),
        green: __('Green'),
        aqua: __('Aqua'),
        red: __('Red'),
        light_purple: __('Light purple'),
        yellow: __('Yellow'),
        white: __('White'),
    })[name] ?? name;

const TEMPLATES: readonly { label: () => string; motd: () => string }[] = [
    { label: () => __('Welcome'), motd: () => __('§6§l✦ §e§lMy Server §6§l✦\n§7Survival · §aOnline now') },
    { label: () => __('Event'), motd: () => __('§b§lWinter Event §f§l❄\n§7Join tonight at §e9 PM§7!') },
    { label: () => __('Maintenance'), motd: () => __('§c§lUnder maintenance\n§7We will be back soon.') },
    { label: () => __('Minimal'), motd: () => __('§f§lMy Server\n§8survival · 1.21') },
];

const OBFUSCATE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#$%&*';

/** The game's text shadow: the same colour at a quarter of its brightness, one pixel down and right. */
const shadowOf = (hex: string) => {
    const value = Number.parseInt(hex.slice(1), 16);
    const channel = (shift: number) => Math.floor(((value >> shift) & 0xff) / 4);

    return `rgb(${channel(16)} ${channel(8)} ${channel(0)})`;
};

function SegmentText({ segment, tick }: { segment: MotdSegment; tick: number }) {
    const style: CSSProperties = {
        color: segment.color,
        fontWeight: segment.bold ? 700 : 400,
        fontStyle: segment.italic ? 'italic' : 'normal',
        textDecorationLine:
            [segment.underline && 'underline', segment.strikethrough && 'line-through'].filter(Boolean).join(' ') ||
            'none',
        textShadow: `2px 2px 0 ${shadowOf(segment.color)}`,
    };
    const text = segment.obfuscated
        ? [...segment.text]
              .map((char, index) => (char === ' ' ? ' ' : OBFUSCATE[(index * 7 + tick * 13) % OBFUSCATE.length]))
              .join('')
        : segment.text;

    return <span style={style}>{text}</span>;
}

/** A 16×16 dirt block, drawn once, as the multiplayer screen tiles it behind the list. */
let dirt: string | null = null;

function dirtTexture(): string {
    if (dirt !== null) {
        return dirt;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    canvas.width = 16;
    canvas.height = 16;
    if (!ctx) {
        return '';
    }

    const shades = ['#6b4a2f', '#5b3d26', '#7a5636', '#4e3420', '#866041', '#634329'];
    let seed = 7;
    const random = () => {
        seed = (seed * 9301 + 49297) % 233280;

        return seed / 233280;
    };

    for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
            ctx.fillStyle = shades[Math.floor(random() * shades.length)]!;
            ctx.fillRect(x, y, 1, 1);
        }
    }

    dirt = canvas.toDataURL();

    return dirt;
}

/** The connection bars: five steps, full green while the server answers, a red cross when it does not. */
function SignalBars({ online }: { online: boolean }) {
    return (
        <span aria-hidden className='inline-flex h-[14px] items-end gap-[2px]'>
            {[3, 5, 7, 10, 14].map((height) => (
                <span
                    key={height}
                    className='w-[3px]'
                    style={{
                        height,
                        background: online ? '#55ff55' : '#555555',
                        boxShadow: online ? '1px 1px 0 #153f15' : '1px 1px 0 #151515',
                    }}
                />
            ))}
        </span>
    );
}

/** One line of the preview, segment by segment. */
function MotdLine({ segments, tick }: { segments: readonly MotdSegment[]; tick: number }) {
    const keys = stableKeys(segments, (segment) => JSON.stringify(segment));

    return (
        <div className='min-h-[21px] overflow-hidden whitespace-pre'>
            {segments.map((segment, at) => (
                <SegmentText key={keys[at]} segment={segment} tick={tick} />
            ))}
        </div>
    );
}

/** The server as the game's multiplayer screen draws it. */
function ServerListPreview({
    motd,
    name,
    icon,
    players,
}: {
    motd: string;
    name: string;
    icon: string | null;
    players: { online: number; max: number } | null;
}) {
    const [tick, setTick] = useState(0);
    const lines = useMemo(() => parseMotd(motd).slice(0, 2), [motd]);
    const obfuscated = lines.some((line) => line.some((segment) => segment.obfuscated));
    const background = useMemo(() => dirtTexture(), []);
    const shadow = '2px 2px 0 #3f3f3f';

    useEffect(() => {
        if (!obfuscated || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        const timer = setInterval(() => setTick((current) => current + 1), 90);

        return () => clearInterval(timer);
    }, [obfuscated]);

    return (
        <div
            data-ui='motd-preview'
            className='overflow-x-auto rounded-md border border-black/60 shadow-inner'
            style={{
                backgroundImage: `linear-gradient(rgb(0 0 0 / 0.72), rgb(0 0 0 / 0.72)), url(${background})`,
                backgroundSize: 'auto, 64px 64px',
                imageRendering: 'pixelated',
                fontFamily: "'Monocraft', var(--font-mono)",
            }}
        >
            <div className='min-w-[34rem] px-3 pt-3 pb-4'>
                <p className='mb-3 text-center text-[15px] text-white' style={{ textShadow: shadow }}>
                    {__('Play Multiplayer')}
                </p>
                {/* The selected entry: a grey outline round a black box, as when it is clicked. */}
                <div className='mx-auto max-w-[30rem] border-2 border-[#808080] bg-black p-[3px]'>
                    <div className='flex gap-[6px]'>
                        {icon ? (
                            <img
                                src={icon}
                                alt=''
                                width={64}
                                height={64}
                                className='size-16 shrink-0 [image-rendering:pixelated]'
                            />
                        ) : (
                            <span
                                aria-hidden
                                className='grid size-16 shrink-0 place-items-center bg-[#5a8a3a] text-3xl shadow-[inset_0_-10px_0_#3d6b28]'
                            >
                                ⛏
                            </span>
                        )}
                        <div className='min-w-0 flex-1 text-[15px] leading-[21px]'>
                            <div className='flex items-start gap-2'>
                                <span className='min-w-0 flex-1 truncate text-white' style={{ textShadow: shadow }}>
                                    {name}
                                </span>
                                <span className='shrink-0 text-[#aaaaaa]' style={{ textShadow: '2px 2px 0 #2a2a2a' }}>
                                    {players ? `${players.online}/${players.max}` : '0/20'}
                                </span>
                                <SignalBars online={players !== null} />
                            </div>
                            {(['first', 'second'] as const).map((line, index) => (
                                <MotdLine key={line} segments={lines[index] ?? []} tick={tick} />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

/** Shrinks a picture to the 64×64 PNG the game wants for server-icon.png. */
async function iconFromFile(file: File): Promise<Blob> {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const side = Math.min(bitmap.width, bitmap.height);

    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
        throw new Error('canvas');
    }

    // The middle square of the picture, so it is not stretched.
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 64, 64);

    return new Promise((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png')
    );
}

/** The server's icon: read from server-icon.png, and replaced with any picture cut down to 64×64. */
function useServerIcon(uuid: string) {
    const queryClient = useQueryClient();
    const iconKey = ['minecraft-icon', uuid] as const;
    const icon = useQuery({
        queryKey: iconKey,
        queryFn: async ({ signal }) =>
            (
                await http.get<{ attributes: { icon: string | null } }>(`/api/client/servers/${uuid}/minecraft/icon`, {
                    signal,
                })
            ).data.attributes.icon,
        enabled: uuid !== '',
        staleTime: 60_000,
    });
    const [uploading, setUploading] = useState(false);

    const upload = async (file: File) => {
        setUploading(true);

        try {
            const png = await iconFromFile(file);
            const url = await getFileUploadUrl(uuid);

            await axios.post(
                url,
                { files: new File([png], 'server-icon.png', { type: 'image/png' }) },
                { headers: { 'Content-Type': 'multipart/form-data' }, params: { directory: '/' } }
            );
            await queryClient.invalidateQueries({ queryKey: iconKey });
            toast.success(__('Server icon updated'), {
                description: __('Restart the server for the multiplayer list to show it.'),
            });
        } catch (error) {
            notifyHttpError(error, __('Unable to upload the icon'));
        } finally {
            setUploading(false);
        }
    };

    return { icon: icon.data ?? null, uploading, upload };
}

function IconPicker({
    hasIcon,
    uploading,
    onPick,
}: {
    hasIcon: boolean;
    uploading: boolean;
    onPick: (file: File) => void;
}) {
    const input = useRef<HTMLInputElement>(null);

    return (
        <div className='mt-2 flex flex-wrap items-center gap-2'>
            <input
                ref={input}
                type='file'
                accept='image/png,image/jpeg,image/webp,image/gif'
                hidden
                onChange={(event) => {
                    const file = event.currentTarget.files?.[0];

                    event.currentTarget.value = '';
                    if (file) {
                        onPick(file);
                    }
                }}
            />
            <Button.Text size='small' isLoading={uploading} onClick={() => input.current?.click()}>
                <ImageUp className='mr-1.5 inline size-4' />
                {hasIcon ? __('Change server icon') : __('Add a server icon')}
            </Button.Text>
            <span className='text-xs text-muted-foreground'>
                {__('Any picture; it is cut to a square and shrunk to 64×64 for you.')}
            </span>
        </div>
    );
}

/** The colour swatches and format buttons, each inserting its § code. */
function CodeToolbar({ disabled, onInsert }: { disabled: boolean; onInsert: (code: string) => void }) {
    const formats = [
        ['l', Bold, __('Bold')],
        ['o', Italic, __('Italic')],
        ['n', Underline, __('Underline')],
        ['m', Strikethrough, __('Strikethrough')],
        ['k', Sparkles, __('Obfuscated')],
        ['r', Eraser, __('Reset formatting')],
    ] as const;

    return (
        <>
            <div className='mt-4 flex flex-wrap gap-1.5' role='toolbar' aria-label={__('Colours')}>
                {MOTD_COLORS.map((color) => (
                    <button
                        key={color.code}
                        type='button'
                        disabled={disabled}
                        onClick={() => onInsert(color.code)}
                        title={`${colorName(color.name)} §${color.code}`}
                        aria-label={`${colorName(color.name)} (§${color.code})`}
                        className='size-9 rounded-md border border-white/15 shadow-sm transition-transform hover:scale-110 active:scale-95 disabled:opacity-40 sm:size-7'
                        style={{ background: color.hex }}
                    />
                ))}
            </div>
            <div className='mt-2 flex flex-wrap gap-1.5' role='toolbar' aria-label={__('Formats')}>
                {formats.map(([code, Icon, label]) => (
                    <button
                        key={code}
                        type='button'
                        disabled={disabled}
                        onClick={() => onInsert(code)}
                        title={`${label} §${code}`}
                        aria-label={`${label} (§${code})`}
                        className='inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background/40 px-2.5 text-xs text-foreground transition-colors hover:border-primary/60 disabled:opacity-40 sm:h-8'
                    >
                        <Icon aria-hidden className='size-3.5' />
                        <span className='hidden sm:inline'>{label}</span>
                    </button>
                ))}
            </div>
        </>
    );
}

function TemplatePicker({ disabled, onPick }: { disabled: boolean; onPick: (motd: string) => void }) {
    return (
        <div className='mt-3'>
            <p className='mb-1.5 text-xs font-medium text-muted-foreground'>{__('Templates')}</p>
            <div className='flex flex-wrap gap-1.5'>
                {TEMPLATES.map((template) => (
                    <button
                        key={template.label()}
                        type='button'
                        disabled={disabled}
                        onClick={() => onPick(template.motd())}
                        className='rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground disabled:opacity-40'
                    >
                        {template.label()}
                    </button>
                ))}
            </div>
        </div>
    );
}

function LineWidths({ text }: { text: string }) {
    const widths = stripMotd(text)
        .split('\n')
        .map((line) => [...line].length);

    return (
        <p
            className={cn(
                'mt-1 text-xs',
                widths.some((width) => width > LINE_WIDTH) ? 'text-warning' : 'text-muted-foreground'
            )}
        >
            {__('Two lines at most; line 1: {{a}} characters, line 2: {{b}} characters. About {{max}} fit on a line.', {
                a: widths[0] ?? 0,
                b: widths[1] ?? 0,
                max: LINE_WIDTH,
            })}
        </p>
    );
}

/** The MOTD being written, from server.properties until it is edited, and saving it back. */
function useMotdDraft(model: MinecraftPageModel) {
    const saved = useMemo(() => {
        const raw = parseProperties(model.properties.content ?? '').motd;

        return raw === undefined ? null : decodePropertyValue(raw);
    }, [model.properties.content]);
    const [draft, setDraftState] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [justSaved, setJustSaved] = useState(false);
    const text = draft ?? saved ?? '';

    const setDraft = (value: string | null) => {
        setJustSaved(false);
        setDraftState(value === null ? null : value.split('\n').slice(0, 2).join('\n'));
    };

    const save = async () => {
        setSaving(true);

        try {
            await model.actions.saveProperties(
                applyProperties(model.properties.content ?? '', { motd: encodePropertyValue(text) })
            );
            setDraftState(null);
            setJustSaved(true);
        } catch {
            // Core has already shown why.
        } finally {
            setSaving(false);
        }
    };

    return { text, dirty: draft !== null && draft !== saved, saving, justSaved, setJustSaved, setDraft, save };
}

function SaveBar({ model, motd }: { model: MinecraftPageModel; motd: ReturnType<typeof useMotdDraft> }) {
    const canRestart = motd.justSaved && model.permissions.restart && model.state === 'running';

    return (
        <div className='mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4'>
            <p className='mr-auto text-xs text-muted-foreground'>
                {motd.justSaved
                    ? __('Saved. Restart the server for the changes to take effect.')
                    : __('Select text first to colour just that part.')}
            </p>
            {canRestart && (
                <Button.Text onClick={() => void model.actions.restart().then(() => motd.setJustSaved(false))}>
                    <RotateCw className='mr-1.5 inline size-4' />
                    {__('Restart now')}
                </Button.Text>
            )}
            {motd.dirty && (
                <Button.Text disabled={motd.saving} onClick={() => motd.setDraft(null)}>
                    {__('Discard')}
                </Button.Text>
            )}
            <Button disabled={!motd.dirty || motd.saving} isLoading={motd.saving} onClick={() => void motd.save()}>
                {__('Save MOTD')}
            </Button>
        </div>
    );
}

/**
 * Designing the server's MOTD (pterodactyl-style-zh): colour and format buttons that insert the
 * game's § codes, a preview drawn like the multiplayer list, and saving it into server.properties.
 */
export default function MotdDesigner({ model, className }: { model: MinecraftPageModel; className?: string }) {
    const server = useCurrentServer();
    const serverIcon = useServerIcon(server?.attributes.uuid ?? '');
    const motd = useMotdDraft(model);
    const area = useRef<HTMLTextAreaElement>(null);
    const canWrite = model.permissions.write && model.properties.exists;
    const { text } = motd;

    const insert = (code: string) => {
        const element = area.current;
        const start = element?.selectionStart ?? text.length;
        const end = element?.selectionEnd ?? text.length;
        const selected = text.slice(start, end);
        // Wrapping a selection resets the style after it, so the rest of the line keeps its look.
        const insertion = selected ? `§${code}${selected}§r` : `§${code}`;

        motd.setDraft(text.slice(0, start) + insertion + text.slice(end));
        requestAnimationFrame(() => {
            const caret = start + insertion.length;

            element?.focus();
            element?.setSelectionRange(caret, caret);
        });
    };

    return (
        <TitledGreyBox title={__('MOTD Designer')} icon={Wand2} className={cn('glass-panel', className)}>
            {!model.properties.exists && !model.properties.loading && (
                <Alert type='info' className='mb-4'>
                    {__(
                        'server.properties is created the first time the server starts; the MOTD can be saved after that.'
                    )}
                </Alert>
            )}
            <ServerListPreview
                motd={text}
                name={server?.attributes.name ?? 'Minecraft Server'}
                icon={serverIcon.icon}
                players={model.status?.reachable ? model.status.players : null}
            />
            {canWrite && (
                <IconPicker
                    hasIcon={serverIcon.icon !== null}
                    uploading={serverIcon.uploading}
                    onPick={(file) => void serverIcon.upload(file)}
                />
            )}

            <CodeToolbar disabled={!canWrite} onInsert={insert} />

            <TextArea
                ref={area}
                aria-label='MOTD'
                value={text}
                rows={2}
                readOnly={!canWrite}
                spellCheck={false}
                onChange={(event) => motd.setDraft(event.currentTarget.value)}
                className='mt-3 w-full resize-none font-mono text-sm leading-relaxed'
            />
            <LineWidths text={text} />

            <TemplatePicker disabled={!canWrite} onPick={motd.setDraft} />

            {canWrite && <SaveBar model={model} motd={motd} />}
        </TitledGreyBox>
    );
}

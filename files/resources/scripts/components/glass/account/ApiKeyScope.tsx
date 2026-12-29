import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Search, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import http from '@/api/http';
import Button from '@/components/elements/Button';
import { RowActionButton } from '@/components/elements/table/RowActions';
import { Dialog } from '@/components/elements/dialog';
import { TextInput } from '@/components/form/controls';
import Checkbox from '@/components/ui/Checkbox';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { notifyHttpError } from '@/plugins/notifications';
import { permissionDescription, permissionGroupTitle, permissionLabel } from '@/views/server/permissionText';

interface Scope {
    readonly servers: readonly string[] | null;
    readonly permissions: readonly string[] | null;
}

interface ScopeCatalog {
    readonly scopes: Readonly<Record<string, Scope>>;
    readonly servers: readonly { readonly uuid: string; readonly identifier: string; readonly name: string }[];
    readonly permissions: readonly {
        readonly name: string;
        readonly description: string;
        readonly keys: readonly { readonly key: string; readonly description: string }[];
    }[];
}

const scopesKey = ['account', 'api-key-scopes'] as const;

const useScopes = () =>
    useQuery({
        queryKey: scopesKey,
        queryFn: async ({ signal }) =>
            (await http.get<ScopeCatalog>('/api/client/account/api-keys/scopes', { signal })).data,
        staleTime: 30_000,
    });

/** What a key may do, in a few words, for the key list. */
export function ApiKeyScopeSummary({ identifier }: { identifier: string }) {
    const { data } = useScopes();
    const scope = data?.scopes[identifier];

    if (!scope || (scope.servers === null && scope.permissions === null)) {
        return <span className='whitespace-nowrap text-xs text-muted-foreground'>{__('Everything you can do')}</span>;
    }

    return (
        <span className='inline-flex flex-wrap items-center gap-1 text-xs'>
            <ShieldCheck aria-hidden className='size-3.5 text-accent' />
            <span className='rounded-sm bg-accent/10 px-1.5 py-0.5 text-accent'>
                {scope.servers === null ? __('All servers') : __('{{count}} servers', { count: scope.servers.length })}
            </span>
            <span className='rounded-sm bg-accent/10 px-1.5 py-0.5 text-accent'>
                {scope.permissions === null
                    ? __('All permissions')
                    : __('{{count}} permissions', { count: scope.permissions.length })}
            </span>
        </span>
    );
}

function LabelledCheckbox({
    label,
    checked,
    onChange,
}: {
    label: string;
    checked: boolean;
    onChange: (on: boolean) => void;
}) {
    return (
        <label className='flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1 text-sm hover:bg-muted/50'>
            <Checkbox checked={checked} onChange={onChange} />
            <span className='min-w-0 truncate'>{label}</span>
        </label>
    );
}

function Choice({
    checked,
    onSelect,
    label,
    description,
}: {
    checked: boolean;
    onSelect: () => void;
    label: string;
    description: string;
}) {
    return (
        <button
            type='button'
            role='radio'
            aria-checked={checked}
            onClick={onSelect}
            className={cn(
                'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                checked ? 'border-primary/60 bg-primary/10' : 'border-border hover:border-primary/40'
            )}
        >
            <span
                aria-hidden
                className={cn(
                    'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border',
                    checked ? 'border-primary' : 'border-muted-foreground/50'
                )}
            >
                {checked && <span className='size-2 rounded-full bg-primary' />}
            </span>
            <span>
                <span className='block text-sm font-medium text-foreground'>{label}</span>
                <span className='block text-xs text-muted-foreground'>{description}</span>
            </span>
        </button>
    );
}

function ScopeDialog({
    identifier,
    name,
    open,
    onClose,
}: {
    identifier: string;
    name: string;
    open: boolean;
    onClose: () => void;
}) {
    const { data } = useScopes();
    const queryClient = useQueryClient();
    const [servers, setServers] = useState<Set<string> | null>(null);
    const [permissions, setPermissions] = useState<Set<string> | null>(null);
    const [filter, setFilter] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open && data) {
            const scope = data.scopes[identifier];

            setServers(scope?.servers ? new Set(scope.servers) : null);
            setPermissions(scope?.permissions ? new Set(scope.permissions) : null);
        }
    }, [open, data, identifier]);

    const shownServers = useMemo(() => {
        const needle = filter.trim().toLowerCase();

        return (data?.servers ?? []).filter(
            (server) => !needle || server.name.toLowerCase().includes(needle) || server.identifier.includes(needle)
        );
    }, [data, filter]);

    const toggle = (set: Set<string>, value: string, on: boolean) => {
        const next = new Set(set);

        if (on) {
            next.add(value);
        } else {
            next.delete(value);
        }

        return next;
    };

    const save = async () => {
        setSaving(true);

        try {
            await http.put(`/api/client/account/api-keys/${encodeURIComponent(identifier)}/scopes`, {
                servers: servers ? [...servers] : null,
                permissions: permissions ? [...permissions] : null,
            });
            await queryClient.invalidateQueries({ queryKey: scopesKey });
            toast.success(__('Saved what {{name}} may do', { name }));
            onClose();
        } catch (error) {
            notifyHttpError(error, __('Unable to save the key limits'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={__('What {{name}} may do', { name })}
            preventExternalClose={saving}
        >
            <p className='mb-4 text-sm leading-relaxed text-muted-foreground'>
                {__('A key never does more than you can. Limit it further so a leaked key does less harm.')}
            </p>

            <h3 className='mb-2 text-sm font-semibold'>{__('Servers')}</h3>
            <div role='radiogroup' className='mb-3 grid gap-2 sm:grid-cols-2'>
                <Choice
                    checked={servers === null}
                    onSelect={() => setServers(null)}
                    label={__('All servers')}
                    description={__('Every server you can use, now and later.')}
                />
                <Choice
                    checked={servers !== null}
                    onSelect={() => setServers(servers ?? new Set())}
                    label={__('Only the ones I pick')}
                    description={__('Other servers act as if they did not exist.')}
                />
            </div>
            {servers !== null && (
                <div className='mb-5 rounded-lg border border-border p-2'>
                    {(data?.servers.length ?? 0) > 6 && (
                        <div className='relative mb-2'>
                            <Search
                                aria-hidden
                                className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground'
                            />
                            <TextInput
                                value={filter}
                                onChange={(event) => setFilter(event.currentTarget.value)}
                                placeholder={__('Find a server')}
                                aria-label={__('Find a server')}
                                className='pl-8'
                            />
                        </div>
                    )}
                    <ul className='max-h-48 space-y-1 overflow-y-auto'>
                        {shownServers.map((server) => (
                            <li key={server.uuid}>
                                <LabelledCheckbox
                                    label={`${server.name}  ·  ${server.identifier}`}
                                    checked={servers.has(server.uuid)}
                                    onChange={(on) => setServers(toggle(servers, server.uuid, on))}
                                />
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <h3 className='mb-2 text-sm font-semibold'>{__('Permissions on those servers')}</h3>
            <div role='radiogroup' className='mb-3 grid gap-2 sm:grid-cols-2'>
                <Choice
                    checked={permissions === null}
                    onSelect={() => setPermissions(null)}
                    label={__('All permissions')}
                    description={__('Whatever you can do on each server.')}
                />
                <Choice
                    checked={permissions !== null}
                    onSelect={() => setPermissions(permissions ?? new Set())}
                    label={__('Only the ones I pick')}
                    description={__('Down to single actions, such as only reading files.')}
                />
            </div>
            {permissions !== null && (
                <div className='max-h-[40vh] space-y-3 overflow-y-auto rounded-lg border border-border p-3'>
                    {data?.permissions.map((group) => {
                        const keys = group.keys.map((entry) => entry.key);
                        const all = keys.every((key) => permissions.has(key));

                        return (
                            <section key={group.name}>
                                <div className='mb-1.5 flex items-center justify-between gap-2'>
                                    <span className='text-sm font-medium capitalize'>
                                        {permissionGroupTitle(group.name)}
                                    </span>
                                    <button
                                        type='button'
                                        onClick={() => {
                                            const next = new Set(permissions);

                                            for (const key of keys) {
                                                if (all) {
                                                    next.delete(key);
                                                } else {
                                                    next.add(key);
                                                }
                                            }

                                            setPermissions(next);
                                        }}
                                        className='text-xs text-accent hover:underline'
                                    >
                                        {all ? __('Clear') : __('Select all')}
                                    </button>
                                </div>
                                <ul className='grid gap-1 sm:grid-cols-2'>
                                    {group.keys.map((entry) => {
                                        const short = entry.key.slice(group.name.length + 1);

                                        return (
                                            <li
                                                key={entry.key}
                                                title={permissionDescription(entry.key, entry.description)}
                                            >
                                                <LabelledCheckbox
                                                    label={permissionLabel(group.name, short)}
                                                    checked={permissions.has(entry.key)}
                                                    onChange={(on) =>
                                                        setPermissions(toggle(permissions, entry.key, on))
                                                    }
                                                />
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        );
                    })}
                </div>
            )}

            <Dialog.Footer>
                <Button.Text type='button' disabled={saving} onClick={onClose}>
                    {__('Cancel')}
                </Button.Text>
                <Button type='button' isLoading={saving} onClick={() => void save()}>
                    {__('Save')}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}

/** The key list's action that sets which servers and permissions a key may use. */
export function ApiKeyScopeAction({ identifier, name }: { identifier: string; name: string }) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <RowActionButton
                icon={SlidersHorizontal}
                label={__('Limit what it can do')}
                aria-label={__('Limit what {{name}} can do', { name })}
                onClick={() => setOpen(true)}
            />
            <ScopeDialog identifier={identifier} name={name} open={open} onClose={() => setOpen(false)} />
        </>
    );
}

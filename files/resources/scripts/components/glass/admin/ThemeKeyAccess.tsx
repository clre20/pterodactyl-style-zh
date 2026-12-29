import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Palette } from 'lucide-react';
import http from '@/api/http';
import Button from '@/components/elements/Button';
import { RowActionButton } from '@/components/elements/table/RowActions';
import { Dialog } from '@/components/elements/dialog';
import Select from '@/components/ui/Select';
import { __ } from '@/i18n';
import { notifyHttpError } from '@/plugins/notifications';

/** The theme's admin resources an application key can be given (ApiKeyScopes::ADMIN_RESOURCES). */
export const THEME_KEY_RESOURCES = ['glass_usage', 'glass_quotas', 'glass_appearance', 'glass_server_options'] as const;

export type ThemeKeyResource = (typeof THEME_KEY_RESOURCES)[number];
export type ThemeKeyAccess = Record<ThemeKeyResource, number>;

export const noThemeAccess = (): ThemeKeyAccess => ({
    glass_usage: 0,
    glass_quotas: 0,
    glass_appearance: 0,
    glass_server_options: 0,
});

const labels = () =>
    ({
        glass_usage: {
            title: __('Usage statistics'),
            detail: __('Usage of nodes and servers, host monitoring, data retention'),
        },
        glass_quotas: { title: __('Quotas'), detail: __("Self-service server quotas, the default and each user's") },
        glass_appearance: { title: __('Appearance'), detail: __('Theme colours, announcement, backgrounds') },
        glass_server_options: {
            title: __('Server theme options'),
            detail: __('Whether users may write their own startup command'),
        },
    }) satisfies Record<ThemeKeyResource, { title: string; detail: string }>;

const levels = () => [
    { value: 0, label: __('None') },
    { value: 1, label: __('Read') },
    { value: 3, label: __('Read & Write') },
];

/** The rows of selects for the theme resources, for the create dialog and the edit dialog. */
export function ThemeKeyAccessFields({
    value,
    onChange,
}: {
    value: ThemeKeyAccess;
    onChange: (value: ThemeKeyAccess) => void;
}) {
    const text = labels();

    return (
        <div className='space-y-3'>
            {THEME_KEY_RESOURCES.map((resource) => (
                <div key={resource} className='flex items-center gap-3'>
                    <div className='min-w-0 flex-1'>
                        <p className='text-sm text-foreground'>{text[resource].title}</p>
                        <p className='text-xs text-muted-foreground'>{text[resource].detail}</p>
                    </div>
                    <div className='w-40 shrink-0 sm:w-48'>
                        <Select
                            id={`glass_${resource}`}
                            value={value[resource]}
                            options={levels()}
                            onChange={(level) => onChange({ ...value, [resource]: Number(level) })}
                        />
                    </div>
                </div>
            ))}
        </div>
    );
}

export const saveThemeKeyAccess = (identifier: string, access: ThemeKeyAccess) =>
    http.put(`/api/admin/api-keys/${encodeURIComponent(identifier)}/theme-access`, { access });

/** A key row's action to change its access to the theme's resources. */
export function ThemeKeyAccessAction({ identifier }: { identifier: string }) {
    const [open, setOpen] = useState(false);
    const [access, setAccess] = useState<ThemeKeyAccess>(noThemeAccess);
    const [saving, setSaving] = useState(false);
    const queryClient = useQueryClient();
    const key = ['admin', 'api-keys', identifier, 'theme-access'] as const;
    const { data } = useQuery({
        queryKey: key,
        queryFn: async ({ signal }) =>
            (
                await http.get<{ access: ThemeKeyAccess }>(
                    `/api/admin/api-keys/${encodeURIComponent(identifier)}/theme-access`,
                    { signal }
                )
            ).data.access,
        enabled: open,
    });

    useEffect(() => {
        if (data) {
            setAccess({ ...noThemeAccess(), ...data });
        }
    }, [data]);

    const save = async () => {
        setSaving(true);

        try {
            await saveThemeKeyAccess(identifier, access);
            await queryClient.invalidateQueries({ queryKey: key });
            toast.success(__("Saved the key's access to the theme features"));
            setOpen(false);
        } catch (error) {
            notifyHttpError(error, __('Unable to save the setting'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <RowActionButton
                icon={Palette}
                label={__('Theme features')}
                aria-label={__('Access of {{name}} to the theme features', { name: identifier })}
                onClick={() => setOpen(true)}
            />
            <Dialog
                open={open}
                onClose={() => setOpen(false)}
                title={__('Theme features')}
                preventExternalClose={saving}
            >
                <p className='mb-4 text-sm text-muted-foreground'>
                    {__('What this key may do with the features this theme adds, under /api/application/glass.')}
                </p>
                <ThemeKeyAccessFields value={access} onChange={setAccess} />
                <Dialog.Footer>
                    <Button.Text type='button' disabled={saving} onClick={() => setOpen(false)}>
                        {__('Cancel')}
                    </Button.Text>
                    <Button type='button' isLoading={saving} onClick={() => void save()}>
                        {__('Save')}
                    </Button>
                </Dialog.Footer>
            </Dialog>
        </>
    );
}

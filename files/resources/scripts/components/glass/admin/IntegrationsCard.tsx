import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, ExternalLink, Plug } from 'lucide-react';
import http from '@/api/http';
import Button from '@/components/elements/Button';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { TextInput } from '@/components/form/controls';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { notifyHttpError } from '@/plugins/notifications';

const integrationsKey = ['admin', 'settings', 'integrations'] as const;

/**
 * Admin → Settings → Advanced (pterodactyl-style-zh): the CurseForge API key. With it, CurseForge is
 * a source of mods and plugins beside Modrinth; without one it is not offered.
 */
export default function IntegrationsCard({ className }: { className?: string }) {
    const queryClient = useQueryClient();
    const { data } = useQuery({
        queryKey: integrationsKey,
        queryFn: async ({ signal }) =>
            (await http.get<{ curseforge: { configured: boolean } }>('/api/admin/settings/integrations', { signal }))
                .data,
    });
    const [key, setKey] = useState('');
    const [saving, setSaving] = useState(false);
    const configured = data?.curseforge.configured ?? false;

    const save = async (value: string | null) => {
        setSaving(true);

        try {
            await http.put('/api/admin/settings/integrations', { curseforge_key: value });
            await queryClient.invalidateQueries({ queryKey: integrationsKey });
            setKey('');
            toast.success(value ? __('CurseForge is now available to users') : __('CurseForge is turned off'));
        } catch (error) {
            notifyHttpError(error, __('Unable to save the setting'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <TitledGreyBox title={__('Integrations')} icon={Plug} className={cn('glass-panel', className)}>
            <div className='flex flex-wrap items-center gap-2'>
                <h3 className='text-sm font-semibold'>CurseForge</h3>
                {configured ? (
                    <span className='inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs text-success'>
                        <CheckCircle2 className='size-3.5' />
                        {__('On')}
                    </span>
                ) : (
                    <span className='rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground'>{__('Off')}</span>
                )}
            </div>
            <p className='mt-1 mb-3 text-sm leading-relaxed text-muted-foreground'>
                {__(
                    'With an API key, users can find and install mods and plugins from CurseForge on the Minecraft page. Without one, CurseForge does not show up at all.'
                )}{' '}
                <a
                    href='https://console.curseforge.com/'
                    target='_blank'
                    rel='noreferrer'
                    className='inline-flex items-center gap-0.5 text-accent hover:underline'
                >
                    {__('Get a key')}
                    <ExternalLink aria-hidden className='size-3' />
                </a>
            </p>
            <div className='flex flex-wrap gap-2'>
                <TextInput
                    type='password'
                    autoComplete='off'
                    value={key}
                    onChange={(event) => setKey(event.currentTarget.value)}
                    placeholder={
                        configured ? __('A key is saved; enter a new one to replace it') : __('CurseForge API key')
                    }
                    aria-label={__('CurseForge API key')}
                    className='min-w-56 flex-1'
                />
                <Button disabled={!key.trim() || saving} isLoading={saving} onClick={() => void save(key.trim())}>
                    {__('Save')}
                </Button>
                {configured && (
                    <Button.Danger disabled={saving} onClick={() => void save(null)}>
                        {__('Turn off')}
                    </Button.Danger>
                )}
            </div>
            <p className='mt-2 text-xs text-muted-foreground'>
                {__('The key is checked with CurseForge before it is saved, and stored encrypted.')}
            </p>
        </TitledGreyBox>
    );
}

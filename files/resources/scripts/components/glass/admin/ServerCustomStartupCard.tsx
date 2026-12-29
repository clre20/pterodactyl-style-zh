import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import http from '@/api/http';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import Switch from '@/components/ui/Switch';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { notifyHttpError } from '@/plugins/notifications';

const optionsKey = (id: number) => ['admin', 'servers', id, 'glass-options'] as const;

/**
 * Admin → Servers → (server) → Startup (pterodactyl-style-zh): whether the server's users may
 * write their own startup command on its Startup page.
 */
export default function ServerCustomStartupCard({ serverId, className }: { serverId: number; className?: string }) {
    const queryClient = useQueryClient();
    const { data, isLoading } = useQuery({
        queryKey: optionsKey(serverId),
        queryFn: async ({ signal }) =>
            (await http.get<{ custom_startup: boolean }>(`/api/admin/servers/${serverId}/glass-options`, { signal }))
                .data,
    });

    const change = async (allowed: boolean) => {
        queryClient.setQueryData(optionsKey(serverId), { custom_startup: allowed });

        try {
            await http.put(`/api/admin/servers/${serverId}/glass-options`, { custom_startup: allowed });
            toast.success(
                allowed
                    ? __('Users may now write the startup command')
                    : __('Only administrators can change the startup command now')
            );
        } catch (error) {
            queryClient.setQueryData(optionsKey(serverId), { custom_startup: !allowed });
            notifyHttpError(error, __('Unable to save the setting'));
        }
    };

    return (
        <TitledGreyBox title={__('User Startup Command')} className={cn('glass-panel', className)}>
            <Switch
                controlPosition='end'
                label={__('Let users write the startup command')}
                description={__(
                    "The owner and subusers with the startup update permission can edit the command on the server's Startup page. They can then run anything inside the container and read every variable, hidden ones included."
                )}
                checked={data?.custom_startup ?? false}
                disabled={isLoading}
                onChange={(allowed) => void change(allowed)}
            />
        </TitledGreyBox>
    );
}

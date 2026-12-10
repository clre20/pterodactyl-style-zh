/* oxlint-disable no-restricted-properties, rules/generated-api-mutations -- not in the generated client yet; switch to the generated options after `npm run api:refresh`. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import http from '@/api/http';
import { __ } from '@/i18n';
import type { EggIcon } from '@/lib/serverIcon';
import { notifyHttpError } from '@/plugins/notifications';

type ResolvedIcon = Omit<EggIcon, 'color'>;

export const adminEggIconQueryKey = (eggId: number) => ['admin', 'eggs', eggId, 'icon'] as const;

export const useAdminEggIcon = (eggId: number) =>
    useQuery({
        queryKey: adminEggIconQueryKey(eggId),
        queryFn: async ({ signal }) =>
            (await http.get<{ icon: EggIcon | null }>(`/api/admin/eggs/${eggId}/icon`, { signal })).data.icon,
    });

/** Resolves what an admin typed to a Font Awesome Free icon, for the live preview. */
export const useAdminEggIconPreview = (input: string) =>
    useQuery({
        queryKey: ['admin', 'eggs', 'icon-preview', input] as const,
        enabled: input.trim() !== '',
        staleTime: Infinity,
        queryFn: async ({ signal }) =>
            (
                await http.get<{ icon: ResolvedIcon | null }>('/api/admin/eggs/icon-preview', {
                    params: { icon: input },
                    signal,
                })
            ).data.icon,
    });

export const useUpdateAdminEggIcon = (eggId: number) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (values: { icon: string | null; color: string | null }) =>
            (await http.put<{ icon: EggIcon | null }>(`/api/admin/eggs/${eggId}/icon`, values)).data.icon,
        onSuccess: (icon) => {
            queryClient.setQueryData(adminEggIconQueryKey(eggId), icon);
            toast.success(
                icon
                    ? __('The server icon for this egg has been updated.')
                    : __('This egg now uses the automatic server icon.')
            );
        },
        onError: (error) => notifyHttpError(error, __('Unable to update the server icon')),
    });
};

/* oxlint-disable no-restricted-properties, rules/generated-api-mutations -- the OpenAPI client has not been regenerated for this pterodactyl-style-zh route yet (npm run api:refresh needs the Scribe docs build). */
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import http from '@/api/http';
import { __ } from '@/i18n';
import { setAppearance, type AnnouncementLevel, type AppearanceBootstrap, type BackgroundMode } from '@/lib/appearance';
import { notifyHttpError } from '@/plugins/notifications';

export type BackgroundTarget = 'page' | 'login';

export interface AdminAppearanceSettings {
    preset: string;
    primary: string;
    secondary: string;
    login_subtitle: string;
    footer_text: string;
    announcement_enabled: boolean;
    announcement_level: AnnouncementLevel;
    announcement_text: string;
    background_mode: BackgroundMode;
    background_interval: number;
    /** 0–100, see lib/spring.ts. */
    bounce: number;
    backgrounds: Record<BackgroundTarget, { name: string; url: string }[]>;
    presets: Record<string, [string, string]>;
    limits: { max_backgrounds: number; max_kilobytes: number; min_width: number; min_height: number };
}

export type AdminAppearanceInput = Omit<AdminAppearanceSettings, 'backgrounds' | 'presets' | 'limits'>;

interface AppearanceResponse {
    settings: AdminAppearanceSettings;
    public: AppearanceBootstrap;
}

const ENDPOINT = '/api/admin/settings/appearance';

export const adminAppearanceQueryKey = ['admin', 'settings', 'appearance'] as const;

export const adminAppearanceQueryOptions = () =>
    queryOptions({
        queryKey: adminAppearanceQueryKey,
        queryFn: async () => (await http.get<AppearanceResponse>(ENDPOINT)).data.settings,
    });

export const useAdminAppearance = () => useQuery(adminAppearanceQueryOptions());

/** Stores the saved settings and applies the public values to this page straight away. */
const useApply = () => {
    const queryClient = useQueryClient();

    return (data: AppearanceResponse) => {
        queryClient.setQueryData(adminAppearanceQueryKey, data.settings);
        setAppearance(data.public);
    };
};

export const useUpdateAdminAppearance = () => {
    const apply = useApply();

    return useMutation({
        mutationFn: async (values: AdminAppearanceInput) => (await http.put<AppearanceResponse>(ENDPOINT, values)).data,
        onSuccess: (data) => {
            apply(data);
            toast.success(__('Appearance settings have been updated.'));
        },
        onError: (error) => notifyHttpError(error, __('Unable to update appearance settings')),
    });
};

export const useUploadAdminBackgrounds = () => {
    const apply = useApply();

    return useMutation({
        mutationFn: async ({ target, files }: { target: BackgroundTarget; files: File[] }) => {
            const body = new FormData();

            for (const file of files) {
                body.append('images[]', file);
            }

            return (await http.post<AppearanceResponse>(`${ENDPOINT}/backgrounds/${target}`, body, { timeout: 120000 }))
                .data;
        },
        onSuccess: (data) => {
            apply(data);
            toast.success(__('The background has been updated.'));
        },
        onError: (error) => notifyHttpError(error, __('Unable to upload the background')),
    });
};

export const useDeleteAdminBackground = () => {
    const apply = useApply();

    return useMutation({
        /** Without a name, every background of the target is removed. */
        mutationFn: async ({ target, name }: { target: BackgroundTarget; name?: string }) =>
            (await http.delete<AppearanceResponse>(`${ENDPOINT}/backgrounds/${target}${name ? `/${name}` : ''}`)).data,
        onSuccess: (data, { name }) => {
            apply(data);
            toast.success(name ? __('The background has been removed.') : __('The backgrounds have been removed.'));
        },
        onError: (error) => notifyHttpError(error, __('Unable to remove the background')),
    });
};

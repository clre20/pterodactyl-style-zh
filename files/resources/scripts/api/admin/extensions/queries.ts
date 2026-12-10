import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import type { AxiosResponse } from 'axios';
import { toast } from 'sonner';

import {
    adminClearExtensionSettingFileMutation,
    adminDisableExtensionMutation,
    adminEnableExtensionMutation,
    adminGetExtensionSettingsOptions,
    adminGetExtensionSettingsQueryKey,
    adminInstallExtensionMutation,
    adminListExtensionFormsOptions,
    adminListExtensionsOptions,
    adminListExtensionsQueryKey,
    adminRemoveExtensionMutation,
    adminUpdateExtensionSettingsMutation,
    adminUploadExtensionSettingFileMutation,
} from '@/api/generated/@tanstack/react-query.gen';
import type {
    AdminClearExtensionSettingFileData,
    AdminExtensionFormsResponse,
    AdminDisableExtensionData,
    AdminEnableExtensionData,
    AdminGetExtensionSettingsResponse,
    AdminInstallExtensionData,
    AdminListExtensionsResponse,
    AdminRemoveExtensionData,
    AdminUpdateExtensionSettingsData,
    AdminUploadExtensionSettingFileData,
    Options,
} from '@/api/generated';
import { isObject, isString } from '@/lib/objects';
import { notifyHttpError } from '@/plugins/notifications';
import { __ } from '@/i18n';
// Brings in the typed mutation `meta` (name, email) for builds that only see this module, such as the SDK types.
import type {} from '@/api/client-meta';

export type AdminExtensionsResponse = AdminListExtensionsResponse;
export type AdminExtension = NonNullable<AdminExtensionsResponse['data']>[number];

type AdminExtensionsQueryOptions = { enabled?: boolean };

export const adminExtensionsQueryOptions = () => adminListExtensionsOptions();

/** The extensions whose fields each admin form shows, keyed by form. */
export type AdminExtensionForms = AdminExtensionFormsResponse['data'];

/** Changes only when extensions are enabled or disabled, which asks for a reload. */
export const adminExtensionFormsQueryOptions = (): ReturnType<typeof adminListExtensionFormsOptions> => ({
    ...adminListExtensionFormsOptions(),
    staleTime: Infinity,
});

export const installAdminExtensionInput = (
    file: File,
    enable: boolean,
    replace = false
): Options<AdminInstallExtensionData> => ({
    body: { package: file, enable, replace },
});

/** The installed extension an uploaded package would replace, which the admin has to confirm. */
export type AdminExtensionReplacement = {
    id: string;
    version: string;
    installedVersion: string | null;
    enabled: boolean;
};

/** The `meta` object of the first JSON:API error in a response body. */
const firstErrorMeta = (response: AxiosResponse): unknown => {
    const data: unknown = response.data;
    const first: unknown = isObject(data) && 'errors' in data && Array.isArray(data.errors) ? data.errors[0] : null;

    return isObject(first) && 'meta' in first ? first.meta : null;
};

/** Reads the 409 the install endpoint answers with when the package's id is already installed. */
export const extensionReplacement = (cause: unknown): AdminExtensionReplacement | null => {
    if (!isAxiosError(cause) || cause.response?.status !== 409) {
        return null;
    }

    const meta = firstErrorMeta(cause.response);

    if (!isObject(meta) || !('identifier' in meta) || !('version' in meta) || !isString(meta.identifier)) {
        return null;
    }

    const installed = 'installed_version' in meta ? meta.installed_version : null;

    return {
        id: meta.identifier,
        version: isString(meta.version) ? meta.version : '',
        installedVersion: isString(installed) ? installed : null,
        enabled: 'enabled' in meta && meta.enabled === true,
    };
};

export const enableAdminExtensionInput = (extension: string): Options<AdminEnableExtensionData> => ({
    path: { extension },
    meta: { name: extension },
});

export const disableAdminExtensionInput = (extension: string): Options<AdminDisableExtensionData> => ({
    path: { extension },
    meta: { name: extension },
});

export const removeAdminExtensionInput = (extension: string, name?: string): Options<AdminRemoveExtensionData> => ({
    path: { extension },
    meta: { name: name ?? extension },
});

export type AdminExtensionSettingField = AdminGetExtensionSettingsResponse['data']['schema'][number];
export type AdminExtensionSettingValue = AdminExtensionSettingField['value'];

export const adminExtensionSettingsQueryOptions = (
    extension: string
): ReturnType<typeof adminGetExtensionSettingsOptions> => adminGetExtensionSettingsOptions({ path: { extension } });

export const updateAdminExtensionSettingsInput = (
    extension: string,
    settings: Record<string, AdminExtensionSettingValue>
): Options<AdminUpdateExtensionSettingsData> => ({
    path: { extension },
    body: { settings },
    meta: { name: extension },
});

export const uploadAdminExtensionSettingFileInput = (
    extension: string,
    input: string,
    file: File
): Options<AdminUploadExtensionSettingFileData> => ({
    path: { extension, input },
    body: { file },
});

export const clearAdminExtensionSettingFileInput = (
    extension: string,
    input: string
): Options<AdminClearExtensionSettingFileData> => ({
    path: { extension, input },
});

export const useAdminExtensions = (options?: AdminExtensionsQueryOptions) =>
    useQuery({ ...adminExtensionsQueryOptions(), ...options });

export const useAdminExtensionForms = (options?: AdminExtensionsQueryOptions) =>
    useQuery({ ...adminExtensionFormsQueryOptions(), ...options });

export const useAdminExtensionSettings = (extension: string, options?: { enabled?: boolean }) =>
    useQuery({ ...adminExtensionSettingsQueryOptions(extension), ...options });

export const useUpdateAdminExtensionSettings = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...adminUpdateExtensionSettingsMutation(),
        onSuccess: async (_data, variables) => {
            await queryClient.invalidateQueries({
                queryKey: adminGetExtensionSettingsQueryKey({
                    path: { extension: variables.path.extension },
                }),
            });
            const name = variables.meta?.name ?? __('the extension');

            toast.success(__('Settings saved'), {
                description: __('Settings for {{name}} have been updated.', { name }),
            });
        },
        onError: (error) => notifyHttpError(error, __('Unable to update extension settings')),
    });
};

export const useUploadAdminExtensionSettingFile = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...adminUploadExtensionSettingFileMutation(),
        onSuccess: (data, variables) => {
            queryClient.setQueryData(
                adminGetExtensionSettingsQueryKey({ path: { extension: variables.path.extension } }),
                data
            );
            toast.success(__('File uploaded'));
        },
        onError: (error) => notifyHttpError(error, __('Unable to upload the file')),
    });
};

export const useClearAdminExtensionSettingFile = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...adminClearExtensionSettingFileMutation(),
        onSuccess: (data, variables) => {
            queryClient.setQueryData(
                adminGetExtensionSettingsQueryKey({ path: { extension: variables.path.extension } }),
                data
            );
            toast.success(__('File removed'));
        },
        onError: (error) => notifyHttpError(error, __('Unable to remove the file')),
    });
};

const notifyReloadToApply = (title: string, description: string) =>
    toast.success(title, {
        description: __('{{description}} Reload the page to apply it.', { description }),
        action: { label: __('Reload'), onClick: () => window.location.reload() },
    });

export const useInstallAdminExtension = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...adminInstallExtensionMutation(),
        onSuccess: async (data) => {
            await queryClient.invalidateQueries({ queryKey: adminListExtensionsQueryKey() });
            const description = __('{{name}} has been installed.', { name: data.data?.name ?? __('The extension') });

            if (data.data?.enabled) {
                notifyReloadToApply(__('Extension installed'), description);
            } else {
                toast.success(__('Extension installed'), { description });
            }
        },
        onError: (error) => {
            // The install dialog asks the admin to confirm a replacement instead.
            if (!extensionReplacement(error)) {
                notifyHttpError(error, __('Unable to install extension'));
            }
        },
    });
};

export const useEnableAdminExtension = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...adminEnableExtensionMutation(),
        onSuccess: async (data, variables) => {
            await queryClient.invalidateQueries({ queryKey: adminListExtensionsQueryKey() });
            const fallback = variables.meta?.name ?? __('The extension');

            notifyReloadToApply(
                __('Extension enabled'),
                __('{{name}} has been enabled.', { name: data.data?.name ?? fallback })
            );
        },
        onError: (error) => notifyHttpError(error, __('Unable to enable extension')),
    });
};

export const useDisableAdminExtension = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...adminDisableExtensionMutation(),
        onSuccess: async (data, variables) => {
            await queryClient.invalidateQueries({ queryKey: adminListExtensionsQueryKey() });
            const fallback = variables.meta?.name ?? __('The extension');

            notifyReloadToApply(
                __('Extension disabled'),
                __('{{name}} has been disabled.', { name: data.data?.name ?? fallback })
            );
        },
        onError: (error) => notifyHttpError(error, __('Unable to disable extension')),
    });
};

export const useRemoveAdminExtension = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...adminRemoveExtensionMutation(),
        onSuccess: async (_data, variables) => {
            await queryClient.invalidateQueries({ queryKey: adminListExtensionsQueryKey() });
            const name = variables.meta?.name ?? __('The extension');

            notifyReloadToApply(__('Extension removed'), __('{{name}} has been removed.', { name }));
        },
        onError: (error) => notifyHttpError(error, __('Unable to remove extension')),
    });
};

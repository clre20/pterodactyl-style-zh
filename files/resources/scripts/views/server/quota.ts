import { useCallback, useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { httpErrorToHuman } from '@/api/http';
import {
    useDeleteOwnServer,
    useServerQuota,
    useUpdateServerQuota,
    type QuotaResources,
    type ServerQuota,
} from '@/api/quota';
import { __ } from '@/i18n';
import { notifyHttpError } from '@/plugins/notifications';
import { useLoadedServer } from './loadedServer';

// Self-service servers within a quota (pterodactyl-style-zh).

/** A server its owner manages within their quota. */
export type ManagedServerQuota = Extract<ServerQuota, { enabled: true; owner: true }>;

/** The quota blocks of a server: changing its resources within the quota and deleting it. */
export interface ServerQuotaModel {
    /** The quota the server is managed under, or null when it is not (or has not loaded): the blocks then render nothing. */
    readonly managed: ManagedServerQuota | null;
    /** Resolves the saved resources, or null when saving failed; a failure has already been reported. */
    readonly update: (values: QuotaResources) => Promise<QuotaResources | null>;
    readonly updating: boolean;
    /** Deletes the server for good, given its name typed out, and opens the dashboard; resolves null on success, else the error to show. */
    readonly remove: (name: string) => Promise<string | null>;
    readonly removing: boolean;
}

const isManaged = (quota: ServerQuota | undefined): quota is ManagedServerQuota =>
    !!quota && quota.enabled && quota.owner;

/** The server's quota, loaded only when `active`: owners on the settings page, or a failed install. */
export function useServerQuotaModel(active: boolean): ServerQuotaModel {
    const navigate = useNavigate();
    const uuid = useLoadedServer().attributes.uuid;
    const { data } = useServerQuota(active ? uuid : '');
    const { mutateAsync: updateAsync, isPending: updating } = useUpdateServerQuota(uuid);
    const { mutateAsync: removeAsync, isPending: removing } = useDeleteOwnServer(uuid);
    const managed = active && isManaged(data) ? data : null;

    const update = useCallback(
        async (values: QuotaResources) => {
            try {
                const saved = await updateAsync(values);

                toast.success(__('Resources updated'), {
                    description: __('Restart the server for the new CPU and memory limits to take effect.'),
                });

                return saved;
            } catch (cause) {
                notifyHttpError(cause, __('Unable to update resources'));

                return null;
            }
        },
        [updateAsync]
    );
    const remove = useCallback(
        async (name: string) => {
            try {
                await removeAsync(name);
                toast.success(__('Server deleted'));
                void navigate({ to: '/' });

                return null;
            } catch (cause) {
                return httpErrorToHuman(cause);
            }
        },
        [removeAsync, navigate]
    );

    return useMemo(
        () => ({ managed, update, updating, remove, removing }),
        [managed, update, updating, remove, removing]
    );
}

const noQuota = async () => null;

/** A server outside any quota: the blocks render nothing. */
export const unmanagedQuotaFixture = (): ServerQuotaModel => ({
    managed: null,
    update: noQuota,
    updating: false,
    remove: noQuota,
    removing: false,
});

/** A server using part of its owner's quota, with room to grow. */
export const managedQuotaFixture = (name = 'Survival'): ServerQuotaModel => {
    const current: QuotaResources = { cpu: 100, memory: 2048, disk: 10240, databases: 1, backups: 2, allocations: 0 };

    return {
        ...unmanagedQuotaFixture(),
        managed: {
            enabled: true,
            owner: true,
            name,
            status: null,
            current,
            floor: { databases: 1, backups: 0, allocations: 0 },
            minimum: { cpu: 50, memory: 512, disk: 1024 },
            limits: { servers: 3, cpu: 400, memory: 8192, disk: 40960, databases: 4, backups: 6, allocations: 4 },
            usage: { servers: 1, ...current },
            free: { memory: 16384, disk: null },
        },
        update: async (values) => values,
    };
};

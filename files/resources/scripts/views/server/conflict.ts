import { useMemo } from 'react';
import { serverConflict, type ServerConflict } from './state';
import { implementViews } from '../registry';
import { useLoadedServer } from './loadedServer';
import { managedQuotaFixture, unmanagedQuotaFixture, useServerQuotaModel, type ServerQuotaModel } from './quota';

export interface ServerConflictModel {
    /** Why the server's pages are unavailable, or null while they are available. */
    readonly kind: ServerConflict | null;
    /**
     * For an owner whose server failed to install within their quota, the quota to delete it with, so a
     * broken server never holds on to quota; unmanaged otherwise (pterodactyl-style-zh).
     */
    readonly quota: ServerQuotaModel;
}

declare module '../registry' {
    interface ViewModels {
        'server.conflict': ServerConflictModel;
    }
}

function useConflictModel(): ServerConflictModel {
    const server = useLoadedServer();
    const kind = serverConflict(server);
    const { status, server_owner: owner } = server.attributes;
    const quota = useServerQuotaModel(status === 'install_failed' && owner);

    return useMemo(() => ({ kind, quota }), [kind, quota]);
}

const conflictFixture = (kind: ServerConflict, quota = unmanagedQuotaFixture()): ServerConflictModel => ({
    kind,
    quota,
});

implementViews({
    'server.conflict': {
        use: useConflictModel,
        fixtures: {
            installing: () => conflictFixture('installing'),
            installFailed: () => conflictFixture('installing', managedQuotaFixture()),
            suspended: () => conflictFixture('suspended'),
            maintenance: () => conflictFixture('maintenance'),
            transferring: () => conflictFixture('transferring'),
            restoring: () => conflictFixture('restoring-backup'),
        },
    },
});

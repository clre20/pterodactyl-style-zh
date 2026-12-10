/* oxlint-disable no-restricted-properties -- the OpenAPI client has not been regenerated for this pterodactyl-style-zh route yet (npm run api:refresh needs the Scribe docs build). */
import http from '@/api/http';

export type ConflictChoice = 'overwrite' | 'keep' | 'skip';

export interface UnarchiveConflict {
    /** Path relative to the folder the archive is in, e.g. "plugins/Essentials/config.yml". */
    path: string;
    isFile: boolean;
    size: number;
    existingIsFile: boolean;
    existingSize: number;
    canOverwrite: boolean;
}

export interface UnarchiveResult {
    /** Set while extracted files wait for the clashes to be resolved. */
    token: string | null;
    conflicts: UnarchiveConflict[];
}

interface RawConflict {
    path: string;
    is_file: boolean;
    size: number;
    existing_is_file: boolean;
    existing_size: number;
    can_overwrite: boolean;
}

const timeout = {
    timeout: 300000,
    timeoutErrorMessage:
        'It looks like this archive is taking a long time to be unarchived. Once completed the unarchived files will appear.',
};

const url = (uuid: string, action = '') => `/api/client/servers/${uuid}/files/unarchive${action}`;

/** Extracts an archive; returns the clashes instead of replacing anything. */
export const startUnarchive = async (uuid: string, directory: string, file: string): Promise<UnarchiveResult> => {
    const { data } = await http.post<{ attributes: { token: string | null; conflicts?: RawConflict[] } }>(
        url(uuid),
        { root: directory, file },
        timeout
    );

    return {
        token: data.attributes.token,
        conflicts: (data.attributes.conflicts ?? []).map((c) => ({
            path: c.path,
            isFile: c.is_file,
            size: c.size,
            existingIsFile: c.existing_is_file,
            existingSize: c.existing_size,
            canOverwrite: c.can_overwrite,
        })),
    };
};

export const resolveUnarchive = async (
    uuid: string,
    directory: string,
    file: string,
    token: string,
    choices: Record<string, ConflictChoice>
): Promise<void> => {
    await http.post(
        url(uuid, '/resolve'),
        {
            root: directory,
            file,
            token,
            choices: Object.entries(choices).map(([path, choice]) => ({ path, choice })),
        },
        timeout
    );
};

export const cancelUnarchive = async (uuid: string, directory: string, token: string): Promise<void> => {
    await http.post(url(uuid, '/cancel'), { root: directory, token });
};

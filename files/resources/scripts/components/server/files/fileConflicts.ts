import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { queryClient } from '@/api/queryClient';
import { serverFilesQueryKey, serverFilesQueryOptions, type FileObject } from '@/api/server/files/queries';
import { cancelUnarchive, resolveUnarchive, startUnarchive, type ConflictChoice } from '@/api/server/files/unarchive';
import { notifyHttpError } from '@/plugins/notifications';
import { __ } from '@/i18n';

export type { ConflictChoice };

export interface ConflictItem {
    /** Unique per item; for nested files the path relative to the current folder. */
    readonly key: string;
    /** What is shown, e.g. "config.yml" or "plugins/Essentials/config.yml". */
    readonly name: string;
    /** The thing already there is a folder (or the two are of different kinds). */
    readonly isFolder: boolean;
    /** Only a file can replace a file; anything else can be kept as a copy or skipped. */
    readonly canOverwrite: boolean;
    readonly size?: number;
    readonly existingSize?: number;
}

export interface ConflictPrompt {
    readonly kind: 'upload' | 'unarchive';
    /** The archive being extracted. */
    readonly archive?: string;
    readonly items: readonly ConflictItem[];
    /** Files that do not clash and go ahead as usual. */
    readonly others: number;
}

export type ConflictChoices = Record<string, ConflictChoice>;

interface Pending {
    readonly prompt: ConflictPrompt;
    readonly settle: (choices: ConflictChoices | null) => void;
}

/** Questions waiting for the dialog, oldest first; the dialog shows the first. */
let queue: readonly Pending[] = [];
let hosts = 0;
const listeners = new Set<() => void>();

const emit = () => {
    for (const listener of listeners) {
        listener();
    }
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
};

const current = (): Pending | null => queue[0] ?? null;

/** Called by the dialog while it is mounted. Without one, uploads and unarchives behave as in core. */
export function registerFileConflictHost(): () => void {
    hosts++;

    return () => {
        hosts--;

        if (hosts === 0) {
            const dropped = queue;

            queue = [];
            for (const { settle } of dropped) {
                settle(null);
            }

            emit();
        }
    };
}

export const hasFileConflictHost = () => hosts > 0;

/** Resolves with a choice per item, or null when the user cancelled. */
export function askFileConflicts(prompt: ConflictPrompt): Promise<ConflictChoices | null> {
    if (!hasFileConflictHost()) {
        return Promise.resolve(null);
    }

    return new Promise((resolve) => {
        const entry: Pending = {
            prompt,
            settle: (choices) => {
                queue = queue.filter((item) => item !== entry);
                resolve(choices);
                emit();
            },
        };

        queue = [...queue, entry];
        emit();
    });
}

/** The question the dialog shows now, and how to answer it. */
export function useFileConflictPrompt(): Pending | null {
    return useSyncExternalStore(subscribe, current, current);
}

/** "server.properties" -> "server (1).properties", keeping ".tar.gz" style endings together. */
export const copyName = (name: string, n = 1): string => {
    const match = /^(.+?)((?:\.tar)?\.[^.]+)$/.exec(name);

    return match ? `${match[1]} (${n})${match[2]}` : `${name} (${n})`;
};

const availableName = (name: string, taken: ReadonlySet<string>): string => {
    for (let n = 1; ; n++) {
        const candidate = copyName(name, n);

        if (!taken.has(candidate)) {
            return candidate;
        }
    }
};

/**
 * Asks about the files that already exist in the directory, and returns the files to upload:
 * skipped ones left out, "keep both" ones renamed. An empty list means the upload was cancelled.
 */
export async function resolveUploadConflicts(uuid: string, directory: string, files: File[]): Promise<File[]> {
    if (!hasFileConflictHost()) {
        return files;
    }

    // A fresh listing, so a file created since the page loaded is not silently replaced.
    let listing: FileObject[];

    try {
        listing = (await queryClient.fetchQuery({ ...serverFilesQueryOptions(uuid, directory), staleTime: 0 })).data;
    } catch (error) {
        notifyHttpError(error, __('Unable to check for existing files'));
        throw error;
    }

    const existing = new Map(listing.map((file) => [file.attributes.name, file.attributes]));
    const clashing = files.filter((file) => existing.has(file.name));

    if (clashing.length === 0) {
        return files;
    }

    const choices = await askFileConflicts({
        kind: 'upload',
        items: clashing.map((file) => {
            const current = existing.get(file.name)!;

            return {
                key: file.name,
                name: file.name,
                isFolder: !current.is_file,
                canOverwrite: current.is_file,
                size: file.size,
                existingSize: current.is_file ? (current.size ?? undefined) : undefined,
            };
        }),
        others: files.length - clashing.length,
    });

    if (!choices) {
        return [];
    }

    const taken = new Set([...existing.keys(), ...files.map((file) => file.name)]);

    return files.flatMap((file) => {
        const current = existing.get(file.name);

        if (!current) {
            return [file];
        }

        const choice = choices[file.name] ?? 'skip';

        if (choice === 'skip') {
            return [];
        }

        // A folder can never be replaced by a file, so those are renamed even when overwriting.
        if (choice === 'overwrite' && current.is_file) {
            return [file];
        }

        const name = availableName(file.name, taken);

        taken.add(name);

        return [new File([file], name, { type: file.type, lastModified: file.lastModified })];
    });
}

/** Extracts an archive into its directory, asking about every file that already exists there. */
export async function unarchiveWithConflicts(uuid: string, directory: string, file: string): Promise<void> {
    try {
        const { token, conflicts } = await startUnarchive(uuid, directory, file);

        if (token && conflicts.length > 0) {
            const choices = await askFileConflicts({
                kind: 'unarchive',
                archive: file,
                items: conflicts.map((conflict) => ({
                    key: conflict.path,
                    name: conflict.path,
                    isFolder: !conflict.existingIsFile || !conflict.isFile,
                    canOverwrite: conflict.canOverwrite,
                    size: conflict.isFile ? conflict.size : undefined,
                    existingSize: conflict.existingIsFile ? conflict.existingSize : undefined,
                })),
                others: 0,
            });

            if (!choices) {
                await cancelUnarchive(uuid, directory, token).catch(() => {});
                toast(__('Unarchive cancelled'));

                return;
            }

            await resolveUnarchive(uuid, directory, file, token, choices);
        }

        toast.success(__('Unarchive complete'));
    } catch (error) {
        notifyHttpError(error, __('Unable to unarchive file'));
        throw error;
    } finally {
        await queryClient.invalidateQueries({ queryKey: serverFilesQueryKey(uuid, directory) });
    }
}

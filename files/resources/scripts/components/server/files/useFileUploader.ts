import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useCurrentServer, useCurrentServerUuid, type Server } from '@/api/server/queries';
import { useUploadFiles } from '@/api/server/files/queries';
import { useFileUploadActions, useServerDirectory } from '@/state/server';
import type { UploadSource } from '@/views/server/files';
import { notifyHttpError } from '@/plugins/notifications';
import { resolveUploadConflicts } from './fileConflicts';
import {
    folderFromDrop,
    folderFromInput,
    MAX_FOLDER_FILES,
    prepareFolderUpload,
    type FolderUpload,
} from './folderUpload';
import { __ } from '@/i18n';

const UPLOADED_DISPLAY_MS = 500;

const selectUploadSize = (server: Server) => server.attributes.upload_size;

/** Rejects, after an error toast, when a file is over the node's upload limit. */
function checkSizes(files: readonly File[], uploadSize: number) {
    const oversized = files.filter((file) => file.size > uploadSize * 1024 * 1024);

    if (oversized.length === 0) {
        return;
    }

    const message =
        oversized.length === 1
            ? __('{{name}} is larger than the {{limit}} MiB upload limit.', {
                  name: oversized[0]!.name,
                  limit: uploadSize,
              })
            : __('{{n}} files are larger than the {{limit}} MiB upload limit.', {
                  n: oversized.length,
                  limit: uploadSize,
              });

    toast.error(message);
    throw new Error(message);
}

/** pterodactyl-style-zh: a folder, picked or dropped, keeps its layout below the current directory. */
const readFolder = (source: UploadSource): Promise<FolderUpload | null> | FolderUpload | null =>
    'items' in source ? folderFromDrop(source) : folderFromInput(source);

/**
 * Uploads into the current directory, folders with everything in them included; rejects when a
 * file is over the node's upload limit or any file failed, after its error toast.
 */
export default function useFileUploader(): (source: UploadSource) => Promise<void> {
    const removals = useRef(new Map<string, ReturnType<typeof setTimeout>>());
    const { mutateAsync } = useUploadFiles();
    const uuid = useCurrentServerUuid()!;
    const uploadSize = useCurrentServer(selectUploadSize)!;
    const directory = useServerDirectory();
    const { removeFileUpload, pushFileUpload, setUploadProgress } = useFileUploadActions();

    useEffect(() => {
        const pending = removals.current;

        return () => {
            for (const [id, timeout] of pending) {
                clearTimeout(timeout);
                removeFileUpload(id);
            }

            pending.clear();
        };
    }, [removeFileUpload]);

    const send = useCallback(
        async (files: File[], targets?: ReadonlyMap<File, string>, labels?: ReadonlyMap<File, string>) => {
            const { failed } = await mutateAsync({
                uuid,
                directory,
                files,
                targets,
                callbacks: {
                    onFileQueued: (id, file, abort) => {
                        pushFileUpload({
                            id,
                            data: { name: labels?.get(file) ?? file.name, abort, loaded: 0, total: file.size },
                        });
                    },
                    onFileProgress: (id, progress) => setUploadProgress({ id, loaded: progress.loaded }),
                    onFileSettled: (id, outcome) => {
                        if (outcome !== 'uploaded') {
                            removeFileUpload(id);

                            return;
                        }

                        const timeout = setTimeout(() => {
                            removals.current.delete(id);
                            removeFileUpload(id);
                        }, UPLOADED_DISPLAY_MS);

                        removals.current.set(id, timeout);
                    },
                },
            });

            if (failed.length > 0) {
                throw new Error(
                    failed.length === 1
                        ? __('Unable to upload {{name}}.', { name: failed[0]!.name })
                        : __('Unable to upload {{n}} files.', { n: failed.length })
                );
            }
        },
        [mutateAsync, uuid, directory, removeFileUpload, pushFileUpload, setUploadProgress]
    );

    const sendFolder = useCallback(
        async (folder: FolderUpload) => {
            if (folder.files.length > MAX_FOLDER_FILES) {
                const message = __(
                    'A folder can have at most {{count}} files here. Upload it as a .zip and extract it instead.',
                    {
                        count: MAX_FOLDER_FILES,
                    }
                );

                toast.error(message);
                throw new Error(message);
            }

            checkSizes(
                folder.files.map((entry) => entry.file),
                uploadSize
            );

            let files: Awaited<ReturnType<typeof prepareFolderUpload>>;

            try {
                files = await prepareFolderUpload(uuid, directory, folder);
            } catch (error) {
                notifyHttpError(error, __('Unable to prepare the folders'));
                throw error;
            }

            if (!files) {
                return;
            }

            if (files.length === 0) {
                toast.success(__('Folders created'));

                return;
            }

            const base = directory.replace(/\/$/, '');

            await send(
                files.map((entry) => entry.file),
                new Map(files.map((entry) => [entry.file, entry.directory])),
                new Map(
                    files.map((entry) => [
                        entry.file,
                        `${entry.directory.slice(base.length + 1)}/${entry.file.name}`.replace(/^\//, ''),
                    ])
                )
            );
        },
        [uuid, directory, uploadSize, send]
    );

    return useCallback(
        async (source) => {
            // A drop's files and entries are only readable until the drop event ends, so both are
            // taken before anything is awaited.
            const files = 'items' in source ? [...source.files] : [...source];
            const folder = await readFolder(source);

            if (folder) {
                await sendFolder(folder);

                return;
            }

            if (files.length === 0) {
                return;
            }

            checkSizes(files, uploadSize);

            // Asks about names already taken in the directory; nothing left means cancelled.
            const resolved = await resolveUploadConflicts(uuid, directory, files);

            if (resolved.length > 0) {
                await send(resolved);
            }
        },
        [uuid, uploadSize, directory, send, sendFolder]
    );
}

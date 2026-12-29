import { queryClient } from '@/api/queryClient';
import { createDirectoryQuietly, serverFilesQueryOptions } from '@/api/server/files/queries';
import { cleanDirectoryPath } from '@/helpers';
import { askFileConflicts, copyName, hasFileConflictHost, type ConflictItem } from './fileConflicts';
import { __ } from '@/i18n';

/** Folders bigger than this are better zipped and extracted on the server. */
export const MAX_FOLDER_FILES = 5000;

/** A file of an uploaded folder, with where it goes below the current directory. */
export interface FolderUploadFile {
    readonly file: File;
    /** Relative to the current directory, such as "world/region"; empty for the directory itself. */
    readonly directory: string;
}

export interface FolderUpload {
    readonly files: FolderUploadFile[];
    /** Every folder in the upload, empty ones too, parents before their children. */
    readonly directories: string[];
}

const join = (...parts: string[]) => parts.filter(Boolean).join('/');

const parentOf = (path: string) => path.split('/').slice(0, -1).join('/');

/** "a/b/c" → ["a", "a/b", "a/b/c"]. */
const withParents = (path: string) =>
    path
        .split('/')
        .filter(Boolean)
        .map((_, index, parts) => parts.slice(0, index + 1).join('/'));

const byDepth = (a: string, b: string) => a.split('/').length - b.split('/').length || a.localeCompare(b);

function folderUpload(files: FolderUploadFile[], directories: Iterable<string>): FolderUpload {
    const all = new Set<string>();

    for (const directory of [...directories, ...files.map((entry) => entry.directory)]) {
        for (const path of withParents(directory)) {
            all.add(path);
        }
    }

    return { files, directories: [...all].sort(byDepth) };
}

/** Files picked with a folder input carry their path, starting with the folder's own name. */
export function folderFromInput(files: readonly File[]): FolderUpload | null {
    if (!files.some((file) => file.webkitRelativePath.includes('/'))) {
        return null;
    }

    // The browser would send the whole relative path as the file's name; the folders are made here instead.
    const bare = (file: File) => new File([file], file.name, { type: file.type, lastModified: file.lastModified });

    return folderUpload(
        files.map((file) => ({ file: bare(file), directory: parentOf(file.webkitRelativePath) })),
        []
    );
}

const readEntries = (reader: FileSystemDirectoryReader) =>
    new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));

const entryFile = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject));

/** Every entry of a dropped folder; a reader hands them over in batches until it returns none. */
async function allEntries(directory: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
    const reader = directory.createReader();
    const entries: FileSystemEntry[] = [];

    for (;;) {
        // Each batch depends on the one before it.
        // eslint-disable-next-line no-await-in-loop
        const batch = await readEntries(reader);

        if (batch.length === 0) {
            return entries;
        }

        entries.push(...batch);
    }
}

/** Walks a drop, folders and loose files alike. Null when nothing in it is a folder. */
export async function folderFromDrop(source: DataTransfer): Promise<FolderUpload | null> {
    const roots = [...source.items]
        .filter((item) => item.kind === 'file')
        .map((item) => item.webkitGetAsEntry())
        .filter((entry): entry is FileSystemEntry => entry !== null);

    if (!roots.some((entry) => entry.isDirectory)) {
        return null;
    }

    const files: FolderUploadFile[] = [];
    const directories: string[] = [];
    const queue: { entry: FileSystemEntry; directory: string }[] = roots.map((entry) => ({ entry, directory: '' }));

    while (queue.length > 0) {
        const { entry, directory } = queue.shift()!;

        if (entry.isDirectory) {
            const path = join(directory, entry.name);

            directories.push(path);
            // Folders are read one at a time so a huge drop does not open thousands of readers at once.
            // eslint-disable-next-line no-await-in-loop
            const children = await allEntries(entry as FileSystemDirectoryEntry);

            queue.push(...children.map((child) => ({ entry: child, directory: path })));
        } else if (entry.isFile) {
            // eslint-disable-next-line no-await-in-loop
            files.push({ file: await entryFile(entry as FileSystemFileEntry), directory });
        }

        if (files.length > MAX_FOLDER_FILES) {
            break;
        }
    }

    return folderUpload(files, directories);
}

type Listing = Map<string, { isFile: boolean; size: number | undefined }>;

async function listing(uuid: string, directory: string): Promise<Listing> {
    const { data } = await queryClient.fetchQuery({ ...serverFilesQueryOptions(uuid, directory), staleTime: 0 });

    return new Map(
        data.map(({ attributes }) => [
            attributes.name,
            { isFile: attributes.is_file, size: attributes.size ?? undefined },
        ])
    );
}

/** What already exists in the folders the upload goes into; folders that are not there yet have nothing. */
async function existingListings(uuid: string, base: string, upload: FolderUpload) {
    const listings = new Map<string, Listing>([['', await listing(uuid, base)]]);
    const missing = new Set<string>();

    for (const directory of upload.directories) {
        const parent = parentOf(directory);
        const name = directory.split('/').at(-1)!;
        const there = listings.get(parent)?.get(name);

        if (missing.has(parent) || !there) {
            missing.add(directory);
        } else if (there.isFile) {
            // A file has the folder's name; the folder cannot be made there.
            throw new Error(
                __('{{name}} already exists as a file, so the folder cannot be uploaded there.', { name: directory })
            );
        } else {
            // Folders are listed level by level, each depending on its parent.
            // eslint-disable-next-line no-await-in-loop
            listings.set(directory, await listing(uuid, cleanDirectoryPath(join(base, directory))));
        }
    }

    return { listings, missing };
}

/**
 * Asks once about every file of the upload that already exists, and returns the files to send:
 * skipped ones left out, "keep both" ones renamed. Null means the upload was cancelled.
 */
async function resolveFolderConflicts(
    upload: FolderUpload,
    listings: Map<string, Listing>
): Promise<FolderUploadFile[] | null> {
    const clashes = upload.files.filter((entry) => listings.get(entry.directory)?.has(entry.file.name));

    if (clashes.length === 0 || !hasFileConflictHost()) {
        return upload.files;
    }

    const keyOf = (entry: FolderUploadFile) => join(entry.directory, entry.file.name);
    const items: ConflictItem[] = clashes.map((entry) => {
        const current = listings.get(entry.directory)!.get(entry.file.name)!;

        return {
            key: keyOf(entry),
            name: keyOf(entry),
            isFolder: !current.isFile,
            canOverwrite: current.isFile,
            size: entry.file.size,
            existingSize: current.isFile ? current.size : undefined,
        };
    });
    const choices = await askFileConflicts({ kind: 'upload', items, others: upload.files.length - clashes.length });

    if (!choices) {
        return null;
    }

    return upload.files.flatMap((entry) => {
        const current = listings.get(entry.directory)?.get(entry.file.name);

        if (!current) {
            return [entry];
        }

        const choice = choices[keyOf(entry)] ?? 'skip';

        if (choice === 'skip') {
            return [];
        }

        if (choice === 'overwrite' && current.isFile) {
            return [entry];
        }

        const taken = listings.get(entry.directory)!;
        let n = 1;
        let name = copyName(entry.file.name, n);

        while (taken.has(name)) {
            n++;
            name = copyName(entry.file.name, n);
        }

        taken.set(name, { isFile: true, size: entry.file.size });

        return [
            {
                directory: entry.directory,
                file: new File([entry.file], name, { type: entry.file.type, lastModified: entry.file.lastModified }),
            },
        ];
    });
}

/**
 * Gets the server ready for a folder upload: asks about files that exist, then creates the folders
 * that are missing, parents first. Returns the files to send with the full directory each goes to,
 * or null when the upload was cancelled.
 */
export async function prepareFolderUpload(
    uuid: string,
    base: string,
    upload: FolderUpload
): Promise<FolderUploadFile[] | null> {
    const { listings, missing } = await existingListings(uuid, base, upload);
    const files = await resolveFolderConflicts(upload, listings);

    if (!files) {
        return null;
    }

    for (const directory of upload.directories.filter((path) => missing.has(path))) {
        const parent = cleanDirectoryPath(join(base, parentOf(directory)));

        // Each folder needs its parent to exist first.
        // eslint-disable-next-line no-await-in-loop
        await createDirectoryQuietly(uuid, parent, directory.split('/').at(-1)!);
    }

    return files.map((entry) => ({ file: entry.file, directory: cleanDirectoryPath(join(base, entry.directory)) }));
}

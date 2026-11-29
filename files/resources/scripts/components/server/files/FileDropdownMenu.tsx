import React, { memo, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faBoxOpen,
    faCopy,
    faEllipsisH,
    faFileArchive,
    faFileCode,
    faFileDownload,
    faLevelUpAlt,
    faPencilAlt,
    faTrashAlt,
    IconDefinition,
} from '@fortawesome/free-solid-svg-icons';
import RenameFileModal from '@/components/server/files/RenameFileModal';
import { ServerContext } from '@/state/server';
import { join } from 'pathe';
import deleteFiles from '@/api/server/files/deleteFiles';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import copyFile from '@/api/server/files/copyFile';
import Can from '@/components/elements/Can';
import getFileDownloadUrl from '@/api/server/files/getFileDownloadUrl';
import useFlash from '@/plugins/useFlash';
import tw from 'twin.macro';
import { FileObject } from '@/api/server/files/loadDirectory';
import useFileManagerSwr from '@/plugins/useFileManagerSwr';
import DropdownMenu, { menuRowHover } from '@/components/elements/DropdownMenu';
import styled from 'styled-components/macro';
import useEventListener from '@/plugins/useEventListener';
import compressFiles from '@/api/server/files/compressFiles';
import { cancelUnarchive, resolveUnarchive, startUnarchive, UnarchiveResult } from '@/api/server/files/unarchive';
import FileConflictDialog, { ConflictChoice, ConflictItem } from '@/components/server/files/FileConflictDialog';
import isEqual from 'react-fast-compare';
import ChmodFileModal from '@/components/server/files/ChmodFileModal';
import { Dialog } from '@/components/elements/dialog';

import { __ } from '@/i18n';
type ModalType = 'rename' | 'move' | 'chmod';

const StyledRow = styled.div<{ $danger?: boolean }>`
    ${tw`p-2 flex items-center rounded-lg cursor-pointer transition-colors duration-150`};

    &:hover {
        ${(props) => menuRowHover(props.$danger)};
    }
`;

interface RowProps extends React.HTMLAttributes<HTMLDivElement> {
    icon: IconDefinition;
    title: string;
    $danger?: boolean;
}

const Row = ({ icon, title, ...props }: RowProps) => (
    <StyledRow {...props}>
        <FontAwesomeIcon icon={icon} css={tw`text-xs`} fixedWidth />
        <span css={tw`ml-2`}>{title}</span>
    </StyledRow>
);

const FileDropdownMenu = ({ file }: { file: FileObject }) => {
    const onClickRef = useRef<DropdownMenu>(null);
    const [showSpinner, setShowSpinner] = useState(false);
    const [modal, setModal] = useState<ModalType | null>(null);
    const [showConfirmation, setShowConfirmation] = useState(false);
    const [unarchive, setUnarchive] = useState<UnarchiveResult | null>(null);

    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { mutate } = useFileManagerSwr();
    const { clearAndAddHttpError, clearFlashes } = useFlash();
    const directory = ServerContext.useStoreState((state) => state.files.directory);

    useEventListener(`pterodactyl:files:ctx:${file.key}`, (e: CustomEvent) => {
        if (onClickRef.current) {
            onClickRef.current.triggerMenu(e.detail);
        }
    });

    const doDeletion = () => {
        clearFlashes('files');

        // For UI speed, immediately remove the file from the listing before calling the deletion function.
        // If the delete actually fails, we'll fetch the current directory contents again automatically.
        mutate((files) => files.filter((f) => f.key !== file.key), false);

        deleteFiles(uuid, directory, [file.name]).catch((error) => {
            mutate();
            clearAndAddHttpError({ key: 'files', error });
        });
    };

    const doCopy = () => {
        setShowSpinner(true);
        clearFlashes('files');

        copyFile(uuid, join(directory, file.name))
            .then(() => mutate())
            .catch((error) => clearAndAddHttpError({ key: 'files', error }))
            .then(() => setShowSpinner(false));
    };

    const doDownload = () => {
        setShowSpinner(true);
        clearFlashes('files');

        getFileDownloadUrl(uuid, join(directory, file.name))
            .then((url) => {
                // @ts-expect-error this is valid
                window.location = url;
            })
            .catch((error) => clearAndAddHttpError({ key: 'files', error }))
            .then(() => setShowSpinner(false));
    };

    const doArchive = () => {
        setShowSpinner(true);
        clearFlashes('files');

        compressFiles(uuid, directory, [file.name])
            .then(() => mutate())
            .catch((error) => clearAndAddHttpError({ key: 'files', error }))
            .then(() => setShowSpinner(false));
    };

    // The archive is extracted beside the folder first; clashing files wait there until the user picks.
    const doUnarchive = () => {
        setShowSpinner(true);
        clearFlashes('files');

        startUnarchive(uuid, directory, file.name)
            .then((result) => {
                if (result.token) {
                    setUnarchive(result);
                } else {
                    mutate();
                }
            })
            .catch((error) => clearAndAddHttpError({ key: 'files', error }))
            .then(() => setShowSpinner(false));
    };

    const onUnarchiveChoices = (choices: Record<string, ConflictChoice>) => {
        if (!unarchive?.token) return;

        const { token } = unarchive;
        setUnarchive(null);
        setShowSpinner(true);

        resolveUnarchive(uuid, directory, file.name, token, choices)
            .then(() => mutate())
            .catch((error) => {
                mutate();
                clearAndAddHttpError({ key: 'files', error });
            })
            .then(() => setShowSpinner(false));
    };

    const onUnarchiveCancel = () => {
        if (unarchive?.token) {
            cancelUnarchive(uuid, directory, unarchive.token).catch((error) =>
                clearAndAddHttpError({ key: 'files', error })
            );
        }
        setUnarchive(null);
    };

    const unarchiveItems = useMemo<ConflictItem[]>(
        () =>
            (unarchive?.conflicts || []).map((conflict) => ({
                key: conflict.path,
                name: conflict.path,
                isFolder: !conflict.existingIsFile || !conflict.isFile,
                canOverwrite: conflict.canOverwrite,
                size: conflict.isFile ? conflict.size : undefined,
                existingSize: conflict.existingIsFile ? conflict.existingSize : undefined,
            })),
        [unarchive]
    );

    return (
        <>
            <Dialog.Confirm
                open={showConfirmation}
                onClose={() => setShowConfirmation(false)}
                title={file.isFile ? __('Delete File') : __('Delete Directory')}
                confirm={__('Delete')}
                onConfirmed={doDeletion}
            >
                {__('You will not be able to recover the contents of')}{' '}
                <span className={'font-semibold text-gray-50'}>{file.name}</span> {__('once deleted.')}
            </Dialog.Confirm>
            <FileConflictDialog
                open={!!unarchive}
                title={__('Files already exist')}
                description={__('{{count}} of the files in {{archive}} already exist in this folder.', {
                    count: unarchiveItems.length,
                    archive: file.name,
                })}
                items={unarchiveItems}
                note={__(
                    'Everything else in the archive will be extracted as usual. Folders that already exist are merged.'
                )}
                cancelLabel={__('Cancel')}
                confirmLabel={__('Unarchive')}
                onCancel={onUnarchiveCancel}
                onConfirm={onUnarchiveChoices}
            />
            <DropdownMenu
                ref={onClickRef}
                renderToggle={(onClick) => (
                    <div css={tw`px-4 py-2 hover:text-white`} onClick={onClick}>
                        <FontAwesomeIcon icon={faEllipsisH} />
                        {modal ? (
                            modal === 'chmod' ? (
                                <ChmodFileModal
                                    visible
                                    appear
                                    files={[{ file: file.name, mode: file.modeBits }]}
                                    onDismissed={() => setModal(null)}
                                />
                            ) : (
                                <RenameFileModal
                                    visible
                                    appear
                                    files={[file.name]}
                                    useMoveTerminology={modal === 'move'}
                                    onDismissed={() => setModal(null)}
                                />
                            )
                        ) : null}
                        <SpinnerOverlay visible={showSpinner} fixed size={'large'} />
                    </div>
                )}
            >
                <Can action={'file.update'}>
                    <Row onClick={() => setModal('rename')} icon={faPencilAlt} title={__('Rename')} />
                    <Row onClick={() => setModal('move')} icon={faLevelUpAlt} title={__('Move')} />
                    <Row onClick={() => setModal('chmod')} icon={faFileCode} title={__('Permissions')} />
                </Can>
                {file.isFile && (
                    <Can action={'file.create'}>
                        <Row onClick={doCopy} icon={faCopy} title={__('Copy')} />
                    </Can>
                )}
                {file.isArchiveType() ? (
                    <Can action={'file.create'}>
                        <Row onClick={doUnarchive} icon={faBoxOpen} title={__('Unarchive')} />
                    </Can>
                ) : (
                    <Can action={'file.archive'}>
                        <Row onClick={doArchive} icon={faFileArchive} title={__('Archive')} />
                    </Can>
                )}
                {file.isFile && <Row onClick={doDownload} icon={faFileDownload} title={__('Download')} />}
                <Can action={'file.delete'}>
                    <Row onClick={() => setShowConfirmation(true)} icon={faTrashAlt} title={__('Delete')} $danger />
                </Can>
            </DropdownMenu>
        </>
    );
};

export default memo(FileDropdownMenu, isEqual);

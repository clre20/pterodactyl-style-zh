import { __, FailedInstallDelete, IllustratedScreen, PageContentBlock, screenImages, type ErrorArtName } from '@/sdk';
import type { ServerConflict as Conflict, ViewProps } from '@/sdk/theme';

const notices = {
    installing: {
        title: __('Running Installer'),
        image: screenImages.installing,
        message: __('Your server should be ready soon, please try again in a few minutes.'),
    },
    suspended: {
        title: __('Server Suspended'),
        image: screenImages.error,
        message: __('This server is suspended and cannot be accessed.'),
    },
    maintenance: {
        title: __('Node under Maintenance'),
        image: screenImages.error,
        message: __('The node of this server is currently under maintenance.'),
    },
    transferring: {
        title: __('Transferring'),
        image: screenImages.restoring,
        message: __('Your server is being transferred to a new node, please check back later.'),
    },
    'restoring-backup': {
        title: __('Restoring from Backup'),
        image: screenImages.restoring,
        message: __('Your server is currently being restored from a backup, please check back in a few minutes.'),
    },
} satisfies Record<Conflict, { title: string; image: string; message: string }>;

// Each conflict has its own animated drawing.
const conflictArt = {
    installing: 'installing',
    suspended: 'suspended',
    maintenance: 'node-maintenance',
    transferring: 'transferring',
    'restoring-backup': 'restoring',
} satisfies Record<Conflict, ErrorArtName>;

export default function ServerConflict({ model, className }: ViewProps<'server.conflict'>) {
    if (!model.kind) {
        return null;
    }

    const { title, message } = notices[model.kind];

    return (
        <PageContentBlock className={className}>
            <IllustratedScreen title={title} message={message} art={conflictArt[model.kind]} />
            {model.kind === 'installing' && <FailedInstallDelete model={model.quota} />}
        </PageContentBlock>
    );
}

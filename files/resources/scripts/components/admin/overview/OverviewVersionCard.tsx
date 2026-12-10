import type { AdminVersion } from '@/api/admin/version/queries';
import { Alert } from '@/components/elements/alert';
import { __ } from '@/i18n';

export default function OverviewVersionCard({ version }: { version: AdminVersion }) {
    return (
        <Alert
            type={version.is_latest ? 'success' : 'warning'}
            title={version.is_latest ? __('Your panel is up-to-date.') : __('A panel update is available.')}
            className='mb-6'
        >
            {version.is_latest ? (
                <>
                    {__('You are running version')} <code className='font-mono'>{version.current}</code>
                    {__('.')}
                </>
            ) : (
                <>
                    {__('You are running version')} <code className='font-mono'>{version.current}</code>
                    {__('; the latest available is')}{' '}
                    <a
                        href={`https://github.com/pterodactyl/panel/releases/v${version.latest}`}
                        target='_blank'
                        rel='noreferrer'
                        className='font-mono underline transition-colors hover:text-accent'
                    >
                        {version.latest}
                    </a>
                    {__('. Follow the')}{' '}
                    <a
                        href='https://pterodactyl.io/docs/v2/panel/updating'
                        target='_blank'
                        rel='noreferrer'
                        className='underline transition-colors hover:text-accent'
                    >
                        {__('update guide')}
                    </a>{' '}
                    {__('to upgrade.')}
                </>
            )}
        </Alert>
    );
}

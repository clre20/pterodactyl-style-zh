import { useId } from 'react';
import { __, Button, Card, CopyOnClick, Input, ip, Label } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';

export default function ServerSftp({ model, className }: ViewProps<'server.sftp'>) {
    const id = useId();

    if (!model.allowed) {
        return null;
    }

    const host = `${ip(model.ip)}:${model.port}`;

    return (
        <Card title={__('SFTP Details')} className={className}>
            <div>
                <Label htmlFor={`${id}-address`}>{__('Server Address')}</Label>
                <CopyOnClick text={`sftp://${host}`}>
                    <Input id={`${id}-address`} type='text' value={`sftp://${host}`} readOnly />
                </CopyOnClick>
            </div>
            <div className='mt-6'>
                <Label htmlFor={`${id}-username`}>{__('Username')}</Label>
                <CopyOnClick text={model.username}>
                    <Input id={`${id}-username`} type='text' value={model.username} readOnly />
                </CopyOnClick>
            </div>
            <div className='mt-6 flex items-center'>
                <div className='flex-1'>
                    <div className='border-l-4 border-accent p-3'>
                        <p className='text-xs text-foreground'>
                            {__('Your SFTP password is the same as the password you use to access this panel.')}
                        </p>
                    </div>
                </div>
                <div className='ml-4'>
                    <a href={`sftp://${model.username}@${host}`}>
                        <Button.Text isSecondary>{__('Launch SFTP')}</Button.Text>
                    </a>
                </div>
            </div>
        </Card>
    );
}

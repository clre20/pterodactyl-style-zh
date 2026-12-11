import { Copy } from 'lucide-react';
import { __, Button, CopyOnClick, Icon, TitledGreyBox } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';

export default function StartupCommand({ model, className }: ViewProps<'server.startup.command'>) {
    return (
        <TitledGreyBox
            title={__('Startup Command')}
            actions={
                model.command && (
                    <CopyOnClick text={model.command}>
                        <Button.Text type='button' size='xsmall' isSecondary aria-label={__('Copy startup command')}>
                            <Icon icon={Copy} className='h-3.5 w-3.5' />
                        </Button.Text>
                    </CopyOnClick>
                )
            }
            className={className}
        >
            <div className='px-1 py-2'>
                {/* One unbroken line that scrolls sideways: wrapping split the command at every '-' flag. */}
                <pre
                    tabIndex={0}
                    aria-label={__('Startup Command')}
                    className='overflow-x-auto whitespace-pre rounded-sm bg-terminal px-4 py-2 font-mono'
                >
                    {model.command}
                </pre>
            </div>
        </TitledGreyBox>
    );
}

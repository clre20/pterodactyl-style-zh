import PageContentBlock from '@/components/elements/PageContentBlock';
import IllustratedScreen, { type ErrorArtName } from '@/components/client-tools/IllustratedScreen';
import { __ } from '@/i18n';
import NotFoundSvg from '@/assets/images/not_found.svg';
import ServerErrorSvg from '@/assets/images/server_error.svg';
import ServerInstallSvg from '@/assets/images/server_installing.svg';
import ServerRestoreSvg from '@/assets/images/server_restore.svg';

/** The panel's illustrations for a `ScreenBlock`. */
export const screenImages = {
    error: ServerErrorSvg,
    installing: ServerInstallSvg,
    notFound: NotFoundSvg,
    restoring: ServerRestoreSvg,
} as const;

interface BaseProps {
    title: string;
    image: string;
    message: string;
    className?: string;
    onRetry?: () => void;
    onBack?: () => void;
}

interface PropsWithRetry extends BaseProps {
    onRetry?: () => void;
    onBack?: never;
}

interface PropsWithBack extends BaseProps {
    onBack?: () => void;
    onRetry?: never;
}

export type ScreenBlockProps = PropsWithBack | PropsWithRetry;

// The pictures were drawn for a light page; each one maps to an animated drawing instead.
const artFor = (image: string): ErrorArtName => {
    switch (image) {
        case NotFoundSvg:
            return 'not-found';
        case ServerInstallSvg:
            return 'installing';
        case ServerRestoreSvg:
            return 'restoring';
        default:
            return 'error';
    }
};

const Screen = ({ art, ...props }: ScreenBlockProps & { art: ErrorArtName }) => {
    const notFound = art === 'not-found';

    return (
        <PageContentBlock className={props.className}>
            <IllustratedScreen
                art={art}
                title={props.title}
                message={props.message}
                code={notFound && /^\d{3}$/.test(props.title)}
                subtitle={notFound && /^\d{3}$/.test(props.title) ? __('Page not found') : undefined}
                onRetry={props.onRetry}
                onBack={props.onBack}
                home={notFound}
            />
        </PageContentBlock>
    );
};

const ScreenBlock = (props: ScreenBlockProps) => <Screen {...props} art={artFor(props.image)} />;

type ServerErrorProps = (Omit<PropsWithBack, 'image' | 'title'> | Omit<PropsWithRetry, 'image' | 'title'>) & {
    title?: string;
};

const ServerError = ({ title = __('Something went wrong'), message, onBack, onRetry, className }: ServerErrorProps) =>
    onRetry ? (
        <ScreenBlock title={title} image={ServerErrorSvg} message={message} onRetry={onRetry} className={className} />
    ) : (
        <ScreenBlock title={title} image={ServerErrorSvg} message={message} onBack={onBack} className={className} />
    );

const AccessDenied = ({ message }: Pick<BaseProps, 'message'>) => (
    <Screen title={__('Access Denied')} image={ServerErrorSvg} message={message} art='denied' />
);

const NotFound = ({ title, message, onBack }: Partial<Pick<ScreenBlockProps, 'title' | 'message' | 'onBack'>>) => (
    <ScreenBlock
        title={title || '404'}
        image={NotFoundSvg}
        message={message || __('The requested resource was not found.')}
        onBack={onBack}
    />
);

export { AccessDenied, ServerError, NotFound };
export default ScreenBlock;

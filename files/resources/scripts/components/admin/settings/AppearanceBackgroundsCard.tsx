import { X } from 'lucide-react';
import { useRef } from 'react';
import { toast } from 'sonner';
import {
    type AdminAppearanceSettings,
    type BackgroundTarget,
    useDeleteAdminBackground,
    useUploadAdminBackgrounds,
} from '@/api/admin/appearance';
import Button from '@/components/elements/Button';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { __ } from '@/i18n';

const ACCEPT = '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
const TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

interface Props {
    target: BackgroundTarget;
    settings: AdminAppearanceSettings;
    title: string;
    description: string;
}

/** Uploads and removes the page or login backgrounds; changes apply immediately, outside the settings form. */
export default function AppearanceBackgroundsCard({ target, settings, title, description }: Props) {
    const input = useRef<HTMLInputElement>(null);
    const upload = useUploadAdminBackgrounds();
    const remove = useDeleteAdminBackground();
    const images = settings.backgrounds[target];
    const {
        max_backgrounds: max,
        max_kilobytes: maxKilobytes,
        min_width: minWidth,
        min_height: minHeight,
    } = settings.limits;
    const free = max - images.length;
    const busy = upload.isPending || remove.isPending;

    const onPick = (list: FileList | null) => {
        const files = list ? [...list] : [];

        if (input.current) {
            input.current.value = '';
        }

        if (files.length === 0) {
            return;
        }

        if (files.length > free) {
            toast.error(__('Up to {{max}} backgrounds can be kept. Remove some before adding more.', { max }));

            return;
        }

        const invalid = files.find((file) => !TYPES.has(file.type) || file.size > maxKilobytes * 1024);

        if (invalid) {
            toast.error(
                __('"{{name}}" is not a PNG, JPG or WebP image of at most {{size}} MB.', {
                    name: invalid.name,
                    size: maxKilobytes / 1024,
                })
            );

            return;
        }

        upload.mutate({ target, files });
    };

    return (
        <TitledGreyBox title={title} className='mt-6'>
            <p className='m-0 text-sm text-muted-foreground'>{description}</p>
            <p className='m-0 mt-1 text-sm text-muted-foreground'>
                {__(
                    'PNG, JPG or WebP, landscape, at least {{width}} × {{height}} pixels (1600 × 900 recommended), up to {{size}} MB each. You can keep up to {{max}} images; with more than one, they are shown at random or as a slideshow.',
                    { width: minWidth, height: minHeight, size: maxKilobytes / 1024, max }
                )}
            </p>
            {images.length > 0 && (
                <ul className='m-0 mt-4 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4'>
                    {images.map((image, index) => (
                        <li
                            key={image.name}
                            className='relative aspect-video overflow-hidden rounded-sm border border-border bg-background'
                        >
                            <img
                                src={image.url}
                                alt={__('Background {{number}}', { number: index + 1 })}
                                loading='lazy'
                                className='h-full w-full object-cover'
                            />
                            <button
                                type='button'
                                disabled={busy}
                                aria-label={__('Remove background')}
                                title={__('Remove background')}
                                onClick={() => remove.mutate({ target, name: image.name })}
                                className='absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-background/70 text-foreground hover:bg-destructive hover:text-destructive-foreground disabled:opacity-50'
                            >
                                <X className='h-4 w-4' aria-hidden />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <input
                ref={input}
                type='file'
                multiple
                accept={ACCEPT}
                aria-label={title}
                className='hidden'
                onChange={(event) => onPick(event.target.files)}
            />
            <div className='mt-4 flex items-center justify-end gap-2'>
                <span className='mr-auto text-sm text-muted-foreground'>
                    {__('{{count}} of {{max}} images', { count: images.length, max })}
                </span>
                <Button
                    type='button'
                    disabled={busy || free <= 0}
                    isLoading={upload.isPending}
                    onClick={() => input.current?.click()}
                >
                    {__('Upload')}
                </Button>
                <Button.Danger
                    type='button'
                    disabled={busy || images.length === 0}
                    isLoading={remove.isPending && !remove.variables?.name}
                    onClick={() => remove.mutate({ target })}
                >
                    {__('Remove all')}
                </Button.Danger>
            </div>
        </TitledGreyBox>
    );
}

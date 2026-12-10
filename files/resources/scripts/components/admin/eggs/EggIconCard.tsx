import { useState } from 'react';
import { Palette } from 'lucide-react';
import { useAdminEggIcon, useAdminEggIconPreview, useUpdateAdminEggIcon } from '@/api/admin/eggs/icon';
import type { AdminEgg } from '@/api/admin/eggs/queries';
import Button from '@/components/elements/Button';
import Label from '@/components/elements/Label';
import ServerEggIcon from '@/components/elements/ServerEggIcon';
import Spinner from '@/components/elements/Spinner';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { TextInput } from '@/components/form/controls';
import Checkbox from '@/components/ui/Checkbox';
import { __ } from '@/i18n';
import { HEX_COLOR, type EggIcon } from '@/lib/serverIcon';
import { useDebouncedValue } from '@/plugins/useDebouncedValue';

// <input type="color"> only accepts #rrggbb.
const pickerFallback = `#${'f'.repeat(6)}`;

/** What the input shows for a saved icon: the bare name, with the style when it is not solid. */
function inputFor(saved: EggIcon | null): string {
    if (!saved) {
        return '';
    }

    switch (saved.style) {
        case 'b':
            return `fa-brands fa-${saved.name}`;
        case 'r':
            return `fa-regular fa-${saved.name}`;
        case 's':
            return saved.name;
    }
}

function IconHelp({ invalid }: { invalid: boolean }) {
    return (
        <p className='mt-1 text-xs text-muted-foreground'>
            {invalid
                ? __('This is not a Font Awesome Free icon.')
                : __(
                      'Enter the name of a Font Awesome Free icon or paste the HTML copied from fontawesome.com. Leave empty to pick an icon automatically from the egg.'
                  )}{' '}
            <a
                href='https://fontawesome.com/search?o=r&m=free'
                target='_blank'
                rel='noreferrer'
                className='underline hover:text-accent'
            >
                {__('Browse icons')}
            </a>
        </p>
    );
}

interface ColourFieldProps {
    color: string;
    enabled: boolean;
    onColorChange: (color: string) => void;
    onEnabledChange: (enabled: boolean) => void;
}

function ColourField({ color, enabled, onColorChange, onEnabledChange }: ColourFieldProps) {
    return (
        <div className='flex flex-wrap items-center gap-3'>
            <label className='inline-flex items-center gap-2 text-sm'>
                <Checkbox checked={enabled} onChange={onEnabledChange} />
                {__('Custom colour')}
            </label>
            <input
                type='color'
                aria-label={__('Icon colour')}
                value={HEX_COLOR.test(color) ? color : pickerFallback}
                disabled={!enabled}
                onChange={(event) => onColorChange(event.currentTarget.value.toLowerCase())}
                className='h-8 w-12 cursor-pointer rounded-sm border border-border bg-transparent disabled:cursor-not-allowed disabled:opacity-50'
            />
            <code className='font-mono text-xs text-muted-foreground'>{enabled ? color : __('Default')}</code>
        </div>
    );
}

function EggIconForm({ egg, saved }: { egg: AdminEgg; saved: EggIcon | null }) {
    const update = useUpdateAdminEggIcon(egg.attributes.id);

    const [icon, setIcon] = useState(() => inputFor(saved));
    const [color, setColor] = useState(saved?.color ?? pickerFallback);
    const [useColor, setUseColor] = useState(!!saved?.color);

    const query = useDebouncedValue(icon.trim(), 300);
    const preview = useAdminEggIconPreview(query);
    const resolved = query === '' ? null : (preview.data ?? null);
    const invalid = query !== '' && preview.isSuccess && preview.data === null;
    const effectiveColor = useColor && HEX_COLOR.test(color) ? color : null;

    const server = {
        egg_features: egg.attributes.features ?? [],
        docker_image: egg.attributes.docker_image,
        invocation: egg.attributes.startup,
        egg_icon: resolved ? { ...resolved, color: effectiveColor } : null,
    };

    return (
        <div className='flex flex-col gap-4 sm:flex-row sm:items-start'>
            <div className='flex flex-col items-center gap-2'>
                <ServerEggIcon server={server} tile className='h-16 w-16 text-3xl' />
                <span className='text-xs text-muted-foreground'>{resolved ? __('Preview') : __('Automatic')}</span>
            </div>
            <div className='flex-1 space-y-4'>
                <div>
                    <Label htmlFor='egg-icon-input'>{__('Icon')}</Label>
                    <TextInput
                        id='egg-icon-input'
                        value={icon}
                        maxLength={200}
                        placeholder={__('e.g. cube, dragon or fa-brands fa-discord')}
                        $hasError={invalid}
                        onChange={(event) => setIcon(event.currentTarget.value)}
                    />
                    <IconHelp invalid={invalid} />
                </div>
                <ColourField color={color} enabled={useColor} onColorChange={setColor} onEnabledChange={setUseColor} />
                <div className='flex flex-wrap justify-end gap-2'>
                    {saved && (
                        <Button
                            isSecondary
                            disabled={update.isPending}
                            onClick={() => {
                                setIcon('');
                                setUseColor(false);
                                update.mutate({ icon: null, color: null });
                            }}
                        >
                            {__('Use Automatic Icon')}
                        </Button>
                    )}
                    <Button
                        isLoading={update.isPending}
                        disabled={invalid}
                        onClick={() => update.mutate({ icon: icon.trim() || null, color: effectiveColor })}
                    >
                        {__('Save Icon')}
                    </Button>
                </div>
            </div>
        </div>
    );
}

/** Admin → Eggs → egg: the Font Awesome Free icon shown for every server using the egg. */
export default function EggIconCard({ egg }: { egg: AdminEgg }) {
    const { data: saved, isLoading } = useAdminEggIcon(egg.attributes.id);

    return (
        <TitledGreyBox icon={Palette} title={__('Server Icon')} className='mb-4'>
            {isLoading ? <Spinner centered /> : <EggIconForm egg={egg} saved={saved ?? null} />}
        </TitledGreyBox>
    );
}

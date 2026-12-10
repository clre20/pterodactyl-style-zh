import { Check } from 'lucide-react';
import { useId } from 'react';
import {
    type AdminAppearanceInput,
    type AdminAppearanceSettings,
    useAdminAppearance,
    useUpdateAdminAppearance,
} from '@/api/admin/appearance';
import { httpErrorToHuman } from '@/api/http';
import AppearanceBackgroundsCard from '@/components/admin/settings/AppearanceBackgroundsCard';
import { Form, useAppForm } from '@/components/form';
import Label from '@/components/elements/Label';
import { ServerError } from '@/components/elements/ScreenBlock';
import Spinner from '@/components/elements/Spinner';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { Alert } from '@/components/elements/alert';
import { __ } from '@/i18n';
import type { AnnouncementLevel, BackgroundMode } from '@/lib/appearance';
import { cn } from '@/lib/cn';

/** Names of the presets the panel ships; a preset added on the server later shows its key. */
const presetLabels = new Map<string, string>([
    ['indigo', __('Indigo')],
    ['violet', __('Violet')],
    ['emerald', __('Emerald')],
    ['amber', __('Amber')],
    ['rose', __('Rose')],
    ['sky', __('Sky')],
]);

const levelOptions: { value: AnnouncementLevel; label: string }[] = [
    { value: 'info', label: __('General information') },
    { value: 'success', label: __('Good news') },
    { value: 'warning', label: __('Warning') },
    { value: 'danger', label: __('Urgent') },
];

const modeOptions: { value: BackgroundMode; label: string }[] = [
    { value: 'random', label: __('Pick one at random for each visit') },
    { value: 'slideshow', label: __('Slideshow: change at a set interval') },
];

function Swatch({
    label,
    colors,
    active,
    onClick,
}: {
    label: string;
    colors: [string, string] | null;
    active: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type='button'
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                'flex items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors duration-150',
                active ? 'border-primary text-foreground' : 'border-border text-muted-foreground hover:text-foreground'
            )}
        >
            <span
                aria-hidden
                className='relative h-5 w-5 shrink-0 rounded-full border border-border'
                style={{
                    background: colors
                        ? `linear-gradient(135deg, ${colors[0]} 50%, ${colors[1]} 50%)`
                        : 'conic-gradient(var(--primary), var(--accent), var(--primary))',
                }}
            >
                {active && <Check className='absolute inset-0 m-auto h-3 w-3 text-primary-foreground drop-shadow' />}
            </span>
            {label}
        </button>
    );
}

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
    const id = useId();

    return (
        <div>
            <Label htmlFor={id}>{label}</Label>
            <div className='flex items-center gap-2'>
                <input
                    id={id}
                    type='color'
                    value={value}
                    onChange={(event) => onChange(event.target.value.toLowerCase())}
                    className='h-9 w-14 cursor-pointer rounded-sm border border-border bg-transparent p-0.5'
                />
                <code className='text-sm text-muted-foreground'>{value}</code>
            </div>
        </div>
    );
}

function AppearanceForm({ settings }: { settings: AdminAppearanceSettings }) {
    const update = useUpdateAdminAppearance();

    const form = useAppForm({
        defaultValues: {
            preset: settings.preset,
            primary: settings.primary,
            secondary: settings.secondary,
            login_subtitle: settings.login_subtitle,
            footer_text: settings.footer_text,
            announcement_enabled: settings.announcement_enabled,
            announcement_level: settings.announcement_level as string,
            announcement_text: settings.announcement_text,
            background_mode: settings.background_mode as string,
            background_interval: settings.background_interval as number | null,
        },
        onSubmit: async ({ value }) => {
            const input: AdminAppearanceInput = {
                ...value,
                announcement_level: value.announcement_level as AnnouncementLevel,
                background_mode: value.background_mode as BackgroundMode,
                background_interval: value.background_interval ?? 30,
            };

            try {
                await update.mutateAsync(input);
            } catch {
                // The mutation shows the error.
            }
        },
    });

    return (
        <Form form={form}>
            <TitledGreyBox title={__('Theme Colour')}>
                <p className='m-0 mb-4 text-sm text-muted-foreground'>
                    {__(
                        'Used for buttons, links, highlights and the background glow in both the client area and the admin area.'
                    )}
                </p>
                <form.Subscribe selector={(state) => state.values}>
                    {(values) => (
                        <>
                            <div className='flex flex-wrap gap-2'>
                                <Swatch
                                    label={__('Theme default')}
                                    colors={null}
                                    active={values.preset === 'theme'}
                                    onClick={() => form.setFieldValue('preset', 'theme')}
                                />
                                {Object.entries(settings.presets).map(([name, colors]) => (
                                    <Swatch
                                        key={name}
                                        label={presetLabels.get(name) ?? name}
                                        colors={colors}
                                        active={values.preset === name}
                                        onClick={() => {
                                            form.setFieldValue('preset', name);
                                            form.setFieldValue('primary', colors[0]);
                                            form.setFieldValue('secondary', colors[1]);
                                        }}
                                    />
                                ))}
                                <Swatch
                                    label={__('Custom colour')}
                                    colors={[values.primary, values.secondary]}
                                    active={values.preset === 'custom'}
                                    onClick={() => form.setFieldValue('preset', 'custom')}
                                />
                            </div>
                            {values.preset === 'custom' && (
                                <div className='mt-4 grid gap-4 sm:grid-cols-2'>
                                    <ColorInput
                                        label={__('Primary colour')}
                                        value={values.primary}
                                        onChange={(color) => form.setFieldValue('primary', color)}
                                    />
                                    <ColorInput
                                        label={__('Secondary colour')}
                                        value={values.secondary}
                                        onChange={(color) => form.setFieldValue('secondary', color)}
                                    />
                                </div>
                            )}
                        </>
                    )}
                </form.Subscribe>
            </TitledGreyBox>

            <TitledGreyBox title={__('Login Page & Footer')} className='mt-6'>
                <form.AppField name='login_subtitle'>
                    {(field) => (
                        <field.TextField
                            type='text'
                            maxLength={60}
                            label={__('Login page subtitle')}
                            placeholder={__('Server control panel')}
                            description={__('The line under the title of the login page. Leave empty to hide it.')}
                        />
                    )}
                </form.AppField>
                <div className='mt-4'>
                    <form.AppField name='footer_text'>
                        {(field) => (
                            <field.TextField
                                type='text'
                                maxLength={120}
                                label={__('Footer text')}
                                description={__(
                                    'Shown at the bottom of the login page and the client area. Leave empty to hide.'
                                )}
                            />
                        )}
                    </form.AppField>
                </div>
            </TitledGreyBox>

            <TitledGreyBox title={__('Announcement')} className='mt-6'>
                <p className='m-0 mb-4 text-sm text-muted-foreground'>
                    {__(
                        'Shown at the top of every page of the client area. Each user can dismiss it; a new message is shown to everyone again.'
                    )}
                </p>
                <form.AppField name='announcement_enabled'>
                    {(field) => <field.SwitchField label={__('Show the announcement')} />}
                </form.AppField>
                <div className='mt-4'>
                    <form.AppField name='announcement_level'>
                        {(field) => <field.SelectField label={__('Style')} options={levelOptions} />}
                    </form.AppField>
                </div>
                <div className='mt-4'>
                    <form.AppField name='announcement_text'>
                        {(field) => (
                            <field.TextAreaField
                                rows={3}
                                maxLength={300}
                                label={__('Message')}
                                placeholder={__('e.g. Maintenance tonight from 23:00 to 23:30.')}
                            />
                        )}
                    </form.AppField>
                </div>
                <form.Subscribe
                    selector={(state) => [state.values.announcement_level, state.values.announcement_text] as const}
                >
                    {([level, text]) =>
                        text.trim() !== '' && (
                            <div className='mt-4'>
                                <Label>{__('Preview')}</Label>
                                <Alert type={level as AnnouncementLevel}>
                                    <span className='whitespace-pre-line'>{text.trim()}</span>
                                </Alert>
                            </div>
                        )
                    }
                </form.Subscribe>
            </TitledGreyBox>

            <TitledGreyBox title={__('Background Rotation')} className='mt-6'>
                <p className='m-0 mb-4 text-sm text-muted-foreground'>
                    {__('Applies to both the page backgrounds and the login backgrounds uploaded below.')}
                </p>
                <div className='grid gap-4 sm:grid-cols-2'>
                    <form.AppField name='background_mode'>
                        {(field) => (
                            <field.SelectField label={__('When there are several backgrounds')} options={modeOptions} />
                        )}
                    </form.AppField>
                    <form.AppField name='background_interval'>
                        {(field) => (
                            <field.NumberField
                                label={__('Slideshow interval (seconds)')}
                                min={5}
                                max={3600}
                                description={__('Between 5 and 3600 seconds. Images fade from one to the next.')}
                            />
                        )}
                    </form.AppField>
                </div>
            </TitledGreyBox>

            <div className='mt-4 flex justify-end'>
                <form.AppForm>
                    <form.SubmitButton>{__('Save Changes')}</form.SubmitButton>
                </form.AppForm>
            </div>
        </Form>
    );
}

/** The "Appearance" tab of the admin settings. It is not affected by APP_ENVIRONMENT_ONLY. */
export default function AppearanceSettingsForm() {
    const { data, error, refetch } = useAdminAppearance();

    if (error && !data) {
        return <ServerError message={httpErrorToHuman(error)} onRetry={() => refetch()} />;
    }

    if (!data) {
        return <Spinner size='large' centered />;
    }

    return (
        <>
            <AppearanceForm settings={data} />
            <AppearanceBackgroundsCard
                target='page'
                settings={data}
                title={__('Page Background')}
                description={__(
                    'Shown behind every page of the client area and the admin area. Without an image, the theme background is used.'
                )}
            />
            <AppearanceBackgroundsCard
                target='login'
                settings={data}
                title={__('Login Background')}
                description={__(
                    'Shown behind the login card and darkened automatically so text stays readable. Without an image, the login page uses the page background.'
                )}
            />
        </>
    );
}

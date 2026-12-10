import { useState } from 'react';
import Button from '@/components/elements/Button';
import { TextInput } from '@/components/form/controls';
import type { UsagePreset, UsageRangeInput } from '@/api/admin/usage/queries';
import { cn } from '@/lib/cn';
import { __ } from '@/i18n';

const PRESETS: { value: UsagePreset; label: string }[] = [
    { value: 'today', label: __('Today') },
    { value: 'month', label: __('This month') },
    { value: 'year', label: __('This year') },
    { value: 'custom', label: __('Custom') },
];

/** Today as Y-m-d in the browser's timezone. */
const today = (): string => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');

    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

interface Props {
    value: UsageRangeInput;
    onChange: (value: UsageRangeInput) => void;
    className?: string;
}

/** Today, this month, this year, or a custom span of days. */
export default function UsageRangePicker({ value, onChange, className }: Props) {
    const [custom, setCustom] = useState(value.range === 'custom');
    const [from, setFrom] = useState(value.from ?? today());
    const [to, setTo] = useState(value.to ?? today());
    const invalid = !from || !to || from > to;

    const pick = (preset: UsagePreset) => {
        if (preset === 'custom') {
            setCustom(true);

            return;
        }

        setCustom(false);
        onChange({ range: preset });
    };

    return (
        <div className={cn('flex flex-wrap items-center gap-2', className)}>
            <div role='group' aria-label={__('Date range')} className='flex flex-wrap gap-1'>
                {PRESETS.map((preset) => {
                    const active = preset.value === 'custom' ? custom : !custom && value.range === preset.value;

                    return (
                        <Button
                            key={preset.value}
                            size='small'
                            color={active ? 'primary' : 'grey'}
                            isSecondary={!active}
                            aria-pressed={active}
                            onClick={() => pick(preset.value)}
                        >
                            {preset.label}
                        </Button>
                    );
                })}
            </div>
            {custom && (
                <form
                    className='flex flex-wrap items-center gap-2'
                    onSubmit={(event) => {
                        event.preventDefault();

                        if (!invalid) {
                            onChange({ range: 'custom', from, to });
                        }
                    }}
                >
                    <TextInput
                        type='date'
                        aria-label={__('Start date')}
                        value={from}
                        max={to || today()}
                        onChange={(event) => setFrom(event.currentTarget.value)}
                        className='w-auto'
                    />
                    <span className='text-sm text-muted-foreground'>{__('to')}</span>
                    <TextInput
                        type='date'
                        aria-label={__('End date')}
                        value={to}
                        min={from}
                        max={today()}
                        onChange={(event) => setTo(event.currentTarget.value)}
                        className='w-auto'
                    />
                    <Button type='submit' size='small' disabled={invalid}>
                        {__('Apply')}
                    </Button>
                </form>
            )}
        </div>
    );
}

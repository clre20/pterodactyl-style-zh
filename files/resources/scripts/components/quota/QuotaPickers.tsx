import { useId, useMemo } from 'react';
import { __ } from '@/i18n';
import Label from '@/components/elements/Label';
import Select from '@/components/ui/Select';
import { eggGroups, type QuotaEggOption, type QuotaNodeOption } from '@/api/quota';

interface PickerProps<T> {
    options: T[];
    value: number[];
    onChange: (value: number[]) => void;
    disabled?: boolean;
    description?: string;
}

/** Pick nodes, grouped by location. */
export function NodePicker({ options, value, onChange, disabled, description }: PickerProps<QuotaNodeOption>) {
    const id = useId();
    const groups = useMemo(() => {
        const byLocation = new Map<string, QuotaNodeOption[]>();

        for (const node of options) {
            byLocation.set(node.location, [...(byLocation.get(node.location) ?? []), node]);
        }

        return [...byLocation]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([location, nodes]) => ({
                label: location,
                options: nodes.map((node) => ({
                    value: node.id,
                    label: node.name,
                })),
            }));
    }, [options]);

    return (
        <div>
            <Label htmlFor={id}>{__('Nodes')}</Label>
            <Select
                id={id}
                multiple
                value={value}
                groups={groups}
                disabled={disabled}
                placeholder={__('Pick nodes')}
                emptyMessage={__('No nodes found.')}
                onChange={(values) => onChange(values.map(Number))}
            />
            {description && <p className='mt-1 text-xs text-muted-foreground'>{description}</p>}
        </div>
    );
}

/** Pick eggs, grouped by their first tag. */
export function EggPicker({ options, value, onChange, disabled, description }: PickerProps<QuotaEggOption>) {
    const id = useId();
    const groups = useMemo(
        () =>
            eggGroups(options, __('Untagged')).map(([tag, eggs]) => ({
                label: tag,
                options: eggs.map((egg) => ({
                    value: egg.id,
                    label: egg.name,
                })),
            })),
        [options]
    );

    return (
        <div>
            <Label htmlFor={id}>{__('Eggs')}</Label>
            <Select
                id={id}
                multiple
                value={value}
                groups={groups}
                disabled={disabled}
                placeholder={__('Pick eggs')}
                emptyMessage={__('No eggs found.')}
                onChange={(values) => onChange(values.map(Number))}
            />
            {description && <p className='mt-1 text-xs text-muted-foreground'>{description}</p>}
        </div>
    );
}

import { __ } from '@/i18n';

export const validateMountName = (value: string): string | undefined => {
    if (value.length < 2) {
        return __('A name must be at least {{min}} characters.', { min: 2 });
    }

    if (value.length > 64) {
        return __('A name must not exceed {{max}} characters.', { max: 64 });
    }

    return undefined;
};

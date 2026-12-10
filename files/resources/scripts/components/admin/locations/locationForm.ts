import { __ } from '@/i18n';

export const validateShortCode = (value: string): string | undefined => {
    if (value.length < 1) {
        return __('A short code must be provided.');
    }

    if (value.length > 60) {
        return __('A short code must not exceed {{max}} characters.', { max: 60 });
    }

    return undefined;
};

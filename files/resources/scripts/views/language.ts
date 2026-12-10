import { useMemo } from 'react';
import { useUpdateAccountLanguage } from '@/api/account/language';
import { currentLanguage, LANGUAGES } from '@/i18n';

// The signed in user's interface language (pterodactyl-style-zh).

export interface LanguageOption {
    /** The language code, such as `en` or `zh`. */
    readonly code: string;
    /** The language's name in that language. */
    readonly label: string;
}

export interface AccountLanguageModel {
    /** The language the panel is shown in. */
    readonly current: string;
    readonly options: readonly LanguageOption[];
    /** Saves the language on the account, for the panel and emails, then reloads the panel in it; a failure has already been reported. */
    readonly save: (code: string) => void;
    /** The language is being saved. */
    readonly saving: boolean;
}

/** The language of the signed in account, saved through the client API. */
export function useAccountLanguageModel(): AccountLanguageModel {
    const { mutate, isPending } = useUpdateAccountLanguage();

    return useMemo(
        () => ({
            current: currentLanguage,
            options: LANGUAGES,
            save: (code: string) => {
                if (code !== currentLanguage) {
                    mutate(code);
                }
            },
            saving: isPending,
        }),
        [mutate, isPending]
    );
}

const noop = () => {};

export const accountLanguageFixture = (options: Partial<AccountLanguageModel> = {}): AccountLanguageModel => ({
    current: 'en',
    options: [
        { code: 'zh', label: '繁體中文' },
        { code: 'en', label: 'English' },
    ],
    save: noop,
    saving: false,
    ...options,
});

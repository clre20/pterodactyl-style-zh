/* oxlint-disable no-restricted-properties, rules/generated-api-mutations -- the OpenAPI client has not been regenerated for this pterodactyl-style-zh route yet (npm run api:refresh needs the Scribe docs build). */
import { useMutation, type UseMutationResult } from '@tanstack/react-query';
import http from '@/api/http';
import { __, currentLanguage, rememberLanguage } from '@/i18n';
import { notifyHttpError } from '@/plugins/notifications';

/** Interface text is fixed per page load, so a new language takes effect on a reload. */
export const reloadInLanguage = (language: string): void => {
    rememberLanguage(language);

    if (language !== currentLanguage) {
        window.location.reload();
    }
};

/** Saves the language on the signed in account (panel and emails), then reloads into it. */
export const useUpdateAccountLanguage = (): UseMutationResult<string, Error, string> =>
    useMutation({
        mutationFn: async (language: string) => {
            await http.put('/api/client/account/language', { language });

            return language;
        },
        onSuccess: (language) => reloadInLanguage(language),
        onError: (error) => notifyHttpError(error, __('Unable to update language')),
    });

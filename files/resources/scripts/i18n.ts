import i18n, { type i18n as I18n } from 'i18next';
import { hashKey, type QueryClient } from '@tanstack/react-query';
import { initReactI18next } from 'react-i18next';
import type { HttpBackendOptions } from 'i18next-http-backend';
import I18NextHttpBackend from 'i18next-http-backend';
import I18NextMultiloadBackendAdapter from 'i18next-multiload-backend-adapter';
import type { UserData } from '@/api/account/types';
import { getBootstrapExtensions, getBootstrapSiteSettings, getBootstrapUser } from '@/bootstrap';

interface MultiloadHttpBackendOptions extends HttpBackendOptions {
    allowMultiLoading: boolean;
}

// Busts the locale cache on every reload under HMR, otherwise once per build.
const hash = import.meta.hot ? Date.now().toString(16) : import.meta.env.WEBPACK_BUILD_HASH;

const localePath = '/locales/locale.json?locale={{lng}}&namespace={{ns}}';

/**
 * Same key as `currentUserQueryKey` in api/account/queries. It is not imported from there:
 * api/http imports this module, and importing the account queries would pull the generated
 * client in before http is initialised (http -> i18n -> generated -> http cycle), leaving the
 * generated client without the panel's axios instance.
 */
const currentUserQueryKey = ['account', 'current-user'] as const;

/**
 * Interface translations keyed by the English text. Each file under locales/zh
 * covers one area of the panel; they are merged into a single `ui` namespace.
 */
const zhUi: Record<string, string> = Object.assign(
    {},
    ...Object.values(
        import.meta.glob<Record<string, string>>('./locales/zh/*.json', { eager: true, import: 'default' })
    )
);

export const LANGUAGES: { code: string; label: string }[] = [
    { code: 'zh', label: '繁體中文' },
    { code: 'en', label: 'English' },
];

const STORAGE_KEY = 'panel:language';

const supported = (code?: string | null): string | null =>
    code && LANGUAGES.some((l) => l.code === code) ? code : null;

const readStored = (): string | null => {
    try {
        return localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
};

/**
 * Extension translations change when the extension is upgraded, not with the panel build,
 * so their URL also carries the revision the panel reported for that extension.
 */
export function localeLoadPath(namespaces: string[]): string {
    const extensionId = namespaces.length === 1 ? /^ext-(.+)::/.exec(namespaces[0]!)?.[1] : undefined;
    const revision = extensionId
        ? getBootstrapExtensions().find((extension) => extension.id === extensionId)?.translations
        : undefined;

    return revision ? `${localePath}&revision=${revision}` : localePath;
}

/**
 * The language for this page load: the signed in user's saved language, then the
 * language picked on the login page, then the panel default.
 */
export const initialLanguage = (): string => {
    // Build tooling evaluates modules outside the browser.
    if (!('window' in globalThis)) {
        return 'en';
    }

    return (
        supported(getBootstrapUser()?.language) ||
        supported(readStored()) ||
        supported(getBootstrapSiteSettings()?.locale) ||
        'en'
    );
};

export const currentLanguage: string = initialLanguage();

export const rememberLanguage = (code: string): void => {
    try {
        localStorage.setItem(STORAGE_KEY, code);
    } catch {
        // Storage can be unavailable (private mode); the account setting still applies.
    }
};

if ('document' in globalThis) {
    document.documentElement.lang = currentLanguage === 'zh' ? 'zh-Hant' : 'en';
}

/**
 * Interface text is resolved once per page load, so a language change reloads the page.
 * This follows the signed in user's saved language, for example right after logging in.
 */
export function followCurrentUserLanguage(queryClient: QueryClient, instance: I18n = i18n): () => void {
    const currentUserHash = hashKey(currentUserQueryKey);

    return queryClient.getQueryCache().subscribe((event) => {
        if (event.type !== 'added' && event.type !== 'updated') {
            return;
        }

        if (event.query.queryHash !== currentUserHash) {
            return;
        }

        const language = supported((event.query.state.data as UserData | undefined)?.language);

        if (language && language !== instance.language) {
            rememberLanguage(language);
            window.location.reload();
        }
    });
}

void i18n
    .use(I18NextMultiloadBackendAdapter)
    .use(initReactI18next)
    .init({
        debug: import.meta.env.DEV,
        lng: currentLanguage,
        fallbackLng: 'en',
        keySeparator: '.',
        partialBundledLanguages: true,
        resources: {
            zh: { ui: zhUi },
        },
        backend: {
            backend: I18NextHttpBackend,
            backendOption: {
                loadPath: (_languages, namespaces) => localeLoadPath(namespaces),
                queryStringParams: { hash },
                allowMultiLoading: true,
            } satisfies MultiloadHttpBackendOptions,
        },
        interpolation: {
            escapeValue: false,
        },
    });

/**
 * Translate a user facing English string. The English text is the key, so a missing
 * translation falls back to the original English. Placeholders use `{{name}}`.
 */
/** Placeholder values for `__`; `context` and `count` pick i18next variants. */
export type TranslateValues = Record<string, string | number | boolean | null | undefined>;

export const __ = (text: string, values?: TranslateValues): string => {
    if (currentLanguage === 'en' && !values) {
        return text;
    }

    return i18n.t(text, {
        ...values,
        lng: currentLanguage,
        ns: 'ui',
        keySeparator: false,
        nsSeparator: false,
        defaultValue: text,
    });
};

export default i18n;

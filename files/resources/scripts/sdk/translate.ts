import { __ as translate, currentLanguage as language, LANGUAGES as languages } from '@/i18n';

/** Values substituted into `{{name}}` placeholders of a translated string. */
export type TranslateValues = Record<string, string | number | boolean | null | undefined>;

/**
 * Translate interface text. The English text is the key, so a missing translation falls back
 * to the English original. Use `{{name}}` placeholders for values.
 */
export const __: (text: string, values?: TranslateValues) => string = translate;

/** The interface language for this page load, e.g. `en` or `zh`. */
export const currentLanguage: string = language;

/** The interface languages users can pick from. */
export const LANGUAGES: readonly { code: string; label: string }[] = languages;

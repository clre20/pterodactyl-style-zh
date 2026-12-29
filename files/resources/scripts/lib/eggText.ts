import { __ } from '@/i18n';

/** Line endings and trailing spaces as the egg files have them differ from egg to egg. */
const normalise = (text: string) =>
    text
        .replaceAll('\r\n', '\n')
        .split('\n')
        .map((line) => line.trimEnd())
        .join('\n')
        .trim();

/**
 * An egg's own text — a variable's name or description, the egg's description — in the panel's
 * language when it is one of the eggs the panel ships (locales/zh/egg-texts.json). Text an
 * administrator wrote stays as written.
 */
export function eggText(text: string): string;
export function eggText(text: string | null | undefined): string | null | undefined;
export function eggText(text: string | null | undefined) {
    if (!text) {
        return text;
    }

    const key = normalise(text);
    const translated = __(key);

    return translated === key ? text : translated;
}

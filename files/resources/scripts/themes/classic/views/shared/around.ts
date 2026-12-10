/** Stands in for an element inside a translated sentence, so the translation decides where it goes. */
export const MARK = '\u0000';

/** The text before and after the marked element in a translated sentence. */
export function around(translated: string): [string, string] {
    const index = translated.indexOf(MARK);

    return index === -1 ? [translated, ''] : [translated.slice(0, index), translated.slice(index + MARK.length)];
}

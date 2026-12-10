import { isString } from '@/lib/objects';

/**
 * Browser storage for the client tools' preferences. Storage can be unavailable (private mode,
 * blocked site data), so every read falls back to the default and every write is best effort.
 */
/** Checks a value read back from storage, the way `isString` in `@/lib/objects` does. */
export type StoredGuard<T> = <V>(value: V) => value is V & T;

export function readStored<T>(key: string, fallback: NoInfer<T>, valid: StoredGuard<T>): T {
    try {
        const raw = localStorage.getItem(key);

        if (raw === null) {
            return fallback;
        }

        const parsed: unknown = JSON.parse(raw);

        return valid(parsed) ? parsed : fallback;
    } catch {
        return fallback;
    }
}

export function writeStored<T>(key: string, value: T): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // The choice lasts until the page is reloaded.
    }
}

export const isStringArray = <V>(value: V): value is V & string[] =>
    Array.isArray(value) && value.every((entry) => isString(entry));

export const isBoolean = <V>(value: V): value is V & boolean => value === true || value === false;

export const oneOf =
    <T extends string>(options: readonly T[]) =>
    <V>(value: V): value is V & T =>
        isString(value) && new Set<string>(options).has(value);

/**
 * Keys for list items that have no id of their own: each item's content, numbered when the same
 * content comes again, so React keeps a row's state with the row rather than with its position.
 */
export function stableKeys<T>(items: readonly T[], keyOf: (item: T) => string): string[] {
    const seen = new Map<string, number>();

    return items.map((item) => {
        const base = keyOf(item);
        const count = (seen.get(base) ?? 0) + 1;

        seen.set(base, count);

        return count === 1 ? base : `${base}#${count}`;
    });
}

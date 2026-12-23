import type { Terminal } from 'ghostty-web';
import { isString } from '@/lib/objects';
import { isBoolean, readStored, writeStored } from '../storage';

/**
 * A plain text copy of what the console terminal shows, for searching and downloading the output.
 * The terminal draws on a canvas, so its text cannot be read back from the page.
 */
const MAX_LINES = 5_000;

let lines: string[] = [];
let version = 0;
let attached: Terminal | null = null;
const listeners = new Set<() => void>();

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]/g;

export const stripAnsi = (text: string): string => text.replace(ANSI, '');

const notify = () => {
    version += 1;
    for (const listener of listeners) {
        listener();
    }
};

let pending = false;

/** Output can arrive hundreds of lines a second, so listeners hear about it once a frame. */
const schedule = () => {
    if (pending) {
        return;
    }

    pending = true;
    requestAnimationFrame(() => {
        pending = false;
        notify();
    });
};

function record(data: string | Uint8Array) {
    const text = stripAnsi(isString(data) ? data : new TextDecoder().decode(data));

    for (const line of text.split(/\r?\n/)) {
        if (line.length > 0) {
            lines.push(line.replaceAll('\r', ''));
        }
    }

    if (lines.length > MAX_LINES) {
        lines = lines.slice(-MAX_LINES);
    }

    schedule();
}

/** Copies every line written to the terminal; returns a function that stops copying. */
export function attachConsoleLog(term: Terminal): () => void {
    const writeln = term.writeln;
    const clear = term.clear;

    term.writeln = (data, callback) => {
        record(data);
        writeln.call(term, data, callback);
    };

    term.clear = () => {
        lines = [];
        notify();
        clear?.call(term);
    };

    attached = term;

    return () => {
        term.writeln = writeln;
        term.clear = clear;
        if (attached === term) {
            attached = null;
        }
    };
}

export const consoleLog = {
    subscribe(listener: () => void) {
        listeners.add(listener);

        return () => {
            listeners.delete(listener);
        };
    },
    version: () => version,
    lines: (): readonly string[] => lines,
    /** Clears the terminal and the copy; the server's own log is untouched. */
    clear() {
        if (attached) {
            attached.clear();
        } else {
            lines = [];
            notify();
        }
    },
};

const HIGHLIGHT_KEY = 'panel:console:highlight';
let highlight = readStored<boolean>(HIGHLIGHT_KEY, true, isBoolean);

export const highlightEnabled = () => highlight;

export function setHighlightEnabled(enabled: boolean) {
    highlight = enabled;
    writeStored(HIGHLIGHT_KEY, enabled);
    notify();
}

// Only clear, case-sensitive log levels and markers count; progress text such as "[Working]" never does.
const ERROR = /\b(?:ERROR|ERR|SEVERE|FATAL|CRITICAL)\b|\b\w*Exception\b|^Traceback \(|^panic: |^E: /;
const WARNING = /\b(?:WARN|WARNING)\b|^W: /;

// Soft foreground colours only: no background or inverse, so nothing paints past the text.
const ERROR_COLOR = '\u001b[38;2;248;132;132m';
const WARNING_COLOR = '\u001b[38;2;236;190;110m';
const DEFAULT_COLOR = '\u001b[39m';

const colourSegment = (segment: string): string => {
    if (ERROR.test(segment)) {
        return `${ERROR_COLOR}${segment}${DEFAULT_COLOR}`;
    }

    return WARNING.test(segment) ? `${WARNING_COLOR}${segment}${DEFAULT_COLOR}` : segment;
};

/**
 * Colours the text of plain error and warning lines; lines the server already coloured keep their colours.
 * Each carriage-return segment is checked on its own and every character is kept, so progress output that
 * rewrites its line draws exactly as it does uncoloured.
 */
export function highlightLine(line: string): string {
    if (!highlight || line.includes('\u001b')) {
        return line;
    }

    return line.includes('\r') ? line.split('\r').map(colourSegment).join('\r') : colourSegment(line);
}

/** Which output the console shows: everything, or only one kind of line. */
export type ConsoleFilter = 'all' | 'warning' | 'error' | 'chat';

let filter: ConsoleFilter = 'all';

export const consoleFilter = {
    get: (): ConsoleFilter => filter,
    set(next: ConsoleFilter) {
        if (next !== filter) {
            filter = next;
            notify();
        }
    },
};

export type ConsoleLineKind = 'info' | 'warning' | 'error' | 'trace' | 'chat';

// A Minecraft chat line: "<name> message", after the log prefix and an optional "[Not Secure]" tag.
const CHAT = /(?:^|\]: )(?:\[[^\]]+\] )?<[\w.§-]{1,32}> /;
// Stack frames and the lines Python and Java print after an error.
const TRACE = /^\s+\S|^Caused by: |^Traceback \(|^\w+(?:\.\w+)*(?:Error|Exception)(?::|$)/;

/**
 * The kind of each line, for filtering and counting. The stack trace printed after an error belongs to
 * it, so one failure counts once. Chat lines are looked for only where `chat` is set (Minecraft).
 */
export function classifyLines(lines: readonly string[], chat: boolean): ConsoleLineKind[] {
    let previous: ConsoleLineKind = 'info';

    return lines.map((line) => {
        let kind: ConsoleLineKind = 'info';

        if ((previous === 'error' || previous === 'trace') && TRACE.test(line)) {
            kind = 'trace';
        } else if (ERROR.test(line)) {
            kind = 'error';
        } else if (WARNING.test(line)) {
            kind = 'warning';
        } else if (chat && CHAT.test(line)) {
            kind = 'chat';
        }

        previous = kind;

        return kind;
    });
}

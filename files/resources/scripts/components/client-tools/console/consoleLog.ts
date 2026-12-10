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

const ERROR = /\b(?:ERROR|SEVERE|FATAL|CRITICAL|Exception|Traceback|panic)\b|\[(?:E|ERR)\]/;
const WARNING = /\b(?:WARN|WARNING|Warning)\b|\[W\]/;

/** Colours a plain error or warning line red or yellow; lines the server already coloured keep their colours. */
export function highlightLine(line: string): string {
    if (!highlight || line.includes('\u001b[')) {
        return line;
    }

    if (ERROR.test(line)) {
        return `\u001b[91m${line}`;
    }

    return WARNING.test(line) ? `\u001b[93m${line}` : line;
}

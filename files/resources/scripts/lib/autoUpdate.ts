import { __ } from '@/i18n';
import { isObject, isString } from '@/lib/objects';

// Moves open tabs onto a new build of the panel once it is installed, without a Ctrl + F5.
// A single-page app never fetches new files on its own: phones in particular keep a tab alive
// for days and only bring it back to the foreground, and once the new build has replaced the
// old one, the parts of the old copy that load on demand are gone from the server.
//
// The build in use is the bundle this page was loaded with. When the person moves to another
// page, and when the tab comes back to the foreground, the tiny build.json written next to the
// bundle is fetched uncached (API calls and live data never trigger it). A different bundle
// shows an "updating" screen and reloads; the new page fades the screen out. It never reloads
// while someone is typing or has the file editor open: it waits until they are done.

const TRIED_KEY = 'panel:update-reload';
const SHOWN_KEY = 'panel:update-screen';
const PRELOAD_KEY = 'panel:preload-reload';
const SCREEN_ID = 'panel-update-screen';
/** Navigation can be quick; the server is asked at most this often. */
const MIN_INTERVAL = 15 * 1000;

interface ScreenText {
    title: string;
    sub: string;
}

interface RouterLike {
    subscribe: (event: 'onResolved', fn: (event: { pathChanged: boolean }) => void) => () => void;
}

const storage = {
    get: (key: string): string | null => {
        try {
            return sessionStorage.getItem(key);
        } catch {
            return null;
        }
    },
    set: (key: string, value: string): void => {
        try {
            sessionStorage.setItem(key, value);
        } catch {
            // Private mode or storage disabled; the reload just isn't guarded.
        }
    },
    remove: (key: string): void => {
        try {
            sessionStorage.removeItem(key);
        } catch {
            // Nothing to clean up.
        }
    },
};

const fileName = (path: string): string => path.split('/').pop() ?? path;

const loadedScript = (): HTMLScriptElement | null =>
    document.querySelector<HTMLScriptElement>('script[type="module"][src*="/bundle."]');

const fetchJson = async (url: URL): Promise<unknown> => {
    url.searchParams.set('t', Date.now().toString(36));

    try {
        const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });

        return response.ok ? await response.json() : null;
    } catch {
        return null;
    }
};

/** The main bundle on the server, from build.json, or the Vite manifest for builds without one. */
const serverBundle = async (assets: URL): Promise<string | null> => {
    const build = await fetchJson(new URL('build.json', assets));

    if (isObject(build) && 'bundle' in build && isString(build.bundle)) {
        return fileName(build.bundle);
    }

    const manifest = await fetchJson(new URL('manifest.json', assets));
    const entry =
        isObject(manifest) && 'resources/scripts/index.tsx' in manifest
            ? manifest['resources/scripts/index.tsx']
            : null;

    return isObject(entry) && 'file' in entry && isString(entry.file) ? fileName(entry.file) : null;
};

// Somewhere a reload would throw away what the person is entering: the file editor, or a
// focused field with something typed in it (a console command, a form half filled in).
// An empty field, like the console input that keeps focus, doesn't hold anything back.
const isBusy = (): boolean => {
    if (/\/files\/(edit|new)(\/|$)/.test(window.location.pathname)) {
        return true;
    }

    const active = document.activeElement as HTMLElement | null;

    if (!active) {
        return false;
    }

    if (active.isContentEditable || active.closest('.cm-editor')) {
        return true;
    }

    if (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA') {
        return false;
    }

    const field = active as HTMLInputElement | HTMLTextAreaElement;

    if (['button', 'submit', 'checkbox', 'radio', 'reset', 'range', 'color', 'file'].includes(field.type)) {
        return false;
    }

    return field.value !== '';
};

// Plain DOM rather than React, so it still shows when the app itself failed to load.
const showScreen = ({ title, sub }: ScreenText): void => {
    if (document.getElementById(SCREEN_ID)) {
        return;
    }

    const style = document.createElement('style');

    style.textContent = `
#${SCREEN_ID}{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;
background:color-mix(in oklab,var(--background) 86%,transparent);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);
color:var(--foreground);font-family:var(--font-sans);
opacity:0;transition:opacity .25s ease}
#${SCREEN_ID}.is-shown{opacity:1}
#${SCREEN_ID} .pus-card{display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;max-width:320px}
#${SCREEN_ID} .pus-ring{width:44px;height:44px;border-radius:50%;border:3px solid var(--border);
border-top-color:var(--primary);border-right-color:var(--accent);animation:pus-spin .8s linear infinite}
#${SCREEN_ID} .pus-title{font-size:16px;font-weight:600;letter-spacing:.01em}
#${SCREEN_ID} .pus-sub{font-size:13px;color:var(--muted-foreground)}
@keyframes pus-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){#${SCREEN_ID} .pus-ring{animation-duration:2.4s}}`;
    document.head.appendChild(style);

    const screen = document.createElement('div');

    screen.id = SCREEN_ID;
    screen.setAttribute('role', 'status');
    screen.setAttribute('aria-live', 'polite');

    const card = document.createElement('div');

    card.className = 'pus-card';
    const ring = document.createElement('div');

    ring.className = 'pus-ring';
    const heading = document.createElement('div');

    heading.className = 'pus-title';
    heading.textContent = title;
    const detail = document.createElement('div');

    detail.className = 'pus-sub';
    detail.textContent = sub;
    card.append(ring, heading, detail);
    screen.appendChild(card);

    (document.body || document.documentElement).appendChild(screen);
    window.requestAnimationFrame(() => screen.classList.add('is-shown'));
};

const updateTo = (bundle: string | null): void => {
    const text: ScreenText = { title: __('Updating to the latest version'), sub: __('Just a moment…') };

    showScreen(text);
    // Remember which build this reload was for. If the server still hands out the old page
    // afterwards (for example a proxy caching the HTML), the next check stops there.
    if (bundle) {
        storage.set(TRIED_KEY, bundle);
    }

    // The new page shows the same screen until it has loaded, then fades it out. The text is
    // kept as written here, as translations may not have loaded yet when that page starts.
    storage.set(SHOWN_KEY, JSON.stringify(text));
    window.setTimeout(() => window.location.reload(), 700);
};

/** The page was reloaded by an update: keep the screen up until the new build has loaded. */
const finishUpdate = (): void => {
    const saved = storage.get(SHOWN_KEY);

    if (!saved) {
        return;
    }

    storage.remove(SHOWN_KEY);

    try {
        showScreen(JSON.parse(saved) as ScreenText);
    } catch {
        return;
    }

    const hide = () =>
        window.setTimeout(() => {
            const screen = document.getElementById(SCREEN_ID);

            if (!screen) {
                return;
            }

            screen.classList.remove('is-shown');
            window.setTimeout(() => screen.remove(), 300);
        }, 400);

    if (document.readyState === 'complete') {
        hide();
    } else {
        window.addEventListener('load', hide, { once: true });
    }
};

/**
 * Starts watching for a new build. Checks run when the router lands on another page and when
 * the tab becomes visible again, never on a timer.
 */
export function watchForUpdates(router: RouterLike): void {
    finishUpdate();

    const script = loadedScript();

    // Development serves unhashed modules: there is no bundle to compare against.
    if (!script || import.meta.env.DEV) {
        return;
    }

    const assets = new URL('./', new URL(script.src, window.location.href));
    const current = fileName(new URL(script.src, window.location.href).pathname);

    let pending: string | null = null;
    let checking = false;
    let updating = false;
    let lastCheck = Date.now();

    const apply = (): void => {
        if (!pending || updating || isBusy()) {
            return;
        }

        updating = true;
        updateTo(pending);
    };

    const check = async (): Promise<void> => {
        if (pending) {
            return apply();
        }

        if (checking || updating || Date.now() - lastCheck < MIN_INTERVAL) {
            return;
        }

        checking = true;
        lastCheck = Date.now();

        const latest = await serverBundle(assets);

        checking = false;
        if (!latest || latest === current || storage.get(TRIED_KEY) === latest) {
            return;
        }

        pending = latest;
        apply();
    };

    router.subscribe('onResolved', (event) => {
        if (event.pathChanged) {
            void check();
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            void check();
        }
    });
    // Restored from the back/forward cache, as mobile browsers do when switching back to a tab.
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            void check();
        }
    });
    // Waiting on the person: go as soon as they leave the field.
    document.addEventListener('focusout', () => window.setTimeout(apply, 0));

    // A part of the old build failed to load because the new build replaced it: reload once.
    window.addEventListener('vite:preloadError', (event) => {
        const last = Number(storage.get(PRELOAD_KEY) || 0);

        if (updating || Date.now() - last < 30 * 1000) {
            return;
        }

        storage.set(PRELOAD_KEY, String(Date.now()));
        event.preventDefault();
        updating = true;
        updateTo(null);
    });
}

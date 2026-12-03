import { history } from '@/components/history';
import { currentLanguage } from '@/i18n';

// Moves everyone onto a new build of the panel as soon as it is installed, on any device,
// without a Ctrl + F5 or clearing the cache. A single-page app never fetches new files on
// its own: phones in particular keep a tab or home screen shortcut alive for days and only
// bring it back to the foreground. And once install.sh has replaced the old files, the
// parts of the old copy that load on demand are gone from the server.
//
// The build in use is the bundle this page was loaded with. Each time the person moves to
// another page, and when the page comes back to the foreground, the asset manifest is
// checked (API calls and live data never trigger it). A different bundle on the server
// shows an "updating" screen and reloads the page; the new page fades the screen out.
// Coming back to the foreground only waits while someone is typing or has the file editor
// open, so nothing they have entered is lost.

const MANIFEST = '/assets/manifest.json';
const VERSION = '/themes/pterodactyl/version.json';
const TRIED_KEY = 'panel:update-reload';
const CHUNK_KEY = 'panel:chunk-reload';
const SHOWN_KEY = 'panel:update-screen';
const SCREEN_ID = 'panel-update-screen';

// The screen can go up before i18next has finished starting, so its two lines are kept here.
const TEXT =
    currentLanguage === 'zh'
        ? { title: '正在更新到最新版', sub: '請稍候…' }
        : { title: 'Updating to the latest version', sub: 'Just a moment…' };

const storage = {
    get: (key: string) => {
        try {
            return sessionStorage.getItem(key);
        } catch {
            return null;
        }
    },
    set: (key: string, value: string) => {
        try {
            sessionStorage.setItem(key, value);
        } catch {
            // Private mode or storage disabled; the reload just won't be guarded.
        }
    },
    remove: (key: string) => {
        try {
            sessionStorage.removeItem(key);
        } catch {
            // Nothing to clean up.
        }
    },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fetchJson = async (url: string): Promise<any> => {
    try {
        const response = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store', credentials: 'same-origin' });

        return response.ok ? await response.json() : null;
    } catch {
        return null;
    }
};

const loadedBundle = (): string | null => {
    const script = document.querySelector<HTMLScriptElement>('script[src*="/assets/bundle."]');

    return script ? new URL(script.src, window.location.href).pathname : null;
};

const serverBundle = async (): Promise<string | null> => {
    const src = (await fetchJson(MANIFEST))?.['main.js']?.src;

    return typeof src === 'string' ? src : null;
};

const serverVersion = async (): Promise<string> => {
    const version = (await fetchJson(VERSION))?.version;

    return typeof version === 'string' && version ? `v${version.replace(/^v/i, '')}` : '';
};

// Somewhere a reload would throw away what the person is entering: the file editor, or a
// focused field with something typed in it (a console command, a form half filled in).
// An empty field, like the console input that keeps focus, doesn't hold anything back.
const isBusy = () => {
    if (/\/files\/(edit|new)(\/|$|#)/.test(window.location.pathname + window.location.hash)) return true;

    const active = document.activeElement as HTMLElement | null;
    if (!active) return false;
    if (active.isContentEditable) return true;
    if (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA') return false;

    const field = active as HTMLInputElement | HTMLTextAreaElement;
    if (['button', 'submit', 'checkbox', 'radio', 'reset'].includes(field.type)) return false;

    return field.value !== '';
};

// Plain DOM rather than React, so it still shows when the app itself failed to load.
const showScreen = (version: string) => {
    if (document.getElementById(SCREEN_ID)) return;

    const style = document.createElement('style');
    style.textContent = `
#${SCREEN_ID}{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;
background:rgba(7,11,20,.86);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:#e6e9f2;
font-family:Inter,'Noto Sans TC','PingFang TC','Microsoft JhengHei',-apple-system,'Segoe UI',Arial,sans-serif;
opacity:0;transition:opacity .25s ease}
#${SCREEN_ID}.is-shown{opacity:1}
#${SCREEN_ID} .pus-card{display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;max-width:320px}
#${SCREEN_ID} .pus-ring{width:44px;height:44px;border-radius:50%;border:3px solid rgba(255,255,255,.12);
border-top-color:rgb(var(--ac-a-l,129 140 248));border-right-color:rgb(var(--ac-b-l,62 183 237));animation:pus-spin .8s linear infinite}
#${SCREEN_ID} .pus-title{font-size:16px;font-weight:600;letter-spacing:.01em}
#${SCREEN_ID} .pus-sub{font-size:13px;color:rgba(230,233,242,.62)}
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
    const title = document.createElement('div');
    title.className = 'pus-title';
    title.textContent = version ? `${TEXT.title} ${version}` : TEXT.title;
    const sub = document.createElement('div');
    sub.className = 'pus-sub';
    sub.textContent = TEXT.sub;
    card.append(ring, title, sub);
    screen.appendChild(card);

    (document.body || document.documentElement).appendChild(screen);
    window.requestAnimationFrame(() => screen.classList.add('is-shown'));
};

const updateTo = async (bundle: string | null) => {
    const version = await serverVersion();
    showScreen(version);
    // Remember which build this reload was for. If the server still hands out the old page
    // afterwards (e.g. a CDN caching HTML) the next check sees it was tried and stops there.
    if (bundle) storage.set(TRIED_KEY, bundle);
    // The new page picks the screen up again and fades it out once it has loaded.
    storage.set(SHOWN_KEY, version || '-');
    window.setTimeout(() => window.location.reload(), 700);
};

// The page was reloaded by an update: keep the screen up until the new build has loaded.
const finishUpdate = () => {
    const version = storage.get(SHOWN_KEY);
    if (!version) return;
    storage.remove(SHOWN_KEY);

    showScreen(version === '-' ? '' : version);
    const hide = () =>
        window.setTimeout(() => {
            const screen = document.getElementById(SCREEN_ID);
            if (!screen) return;
            screen.classList.remove('is-shown');
            window.setTimeout(() => screen.remove(), 300);
        }, 400);

    if (document.readyState === 'complete') hide();
    else window.addEventListener('load', hide, { once: true });
};

export const isChunkLoadError = (error: unknown): boolean => {
    if (!error || typeof error !== 'object') return false;
    const { name, message } = error as { name?: string; message?: string };

    return name === 'ChunkLoadError' || /Loading (CSS )?chunk [\w-]+ failed/i.test(message || '');
};

// Part of the old build failed to load because it is gone from the server: reload once to
// get the current build. Returns true when a reload was started.
export const reloadOnChunkError = (error: unknown): boolean => {
    if (!isChunkLoadError(error)) return false;

    const last = Number(storage.get(CHUNK_KEY) || 0);
    if (Date.now() - last < 30 * 1000) return false;

    storage.set(CHUNK_KEY, String(Date.now()));
    updateTo(null);

    return true;
};

const start = () => {
    finishUpdate();

    const current = loadedBundle();
    // Development builds are served without a hashed bundle; nothing to compare against.
    if (!current) return;

    let pending: string | null = null;
    let checking = false;
    let updating = false;

    const apply = (force: boolean) => {
        if (!pending || updating || (!force && isBusy())) return;
        updating = true;
        updateTo(pending);
    };

    // A new page has been opened: nothing on the old one can be lost, so update right away.
    // Back in the foreground: wait if the person is in the middle of entering something.
    const check = async (navigated: boolean) => {
        if (pending) return apply(navigated);
        if (checking || updating) return;
        checking = true;

        const latest = await serverBundle();
        checking = false;
        if (!latest || latest === current || storage.get(TRIED_KEY) === latest) return;

        pending = latest;
        apply(navigated);
    };

    history.listen(() => check(true));

    const checkIfVisible = () => {
        if (document.visibilityState === 'visible') check(false);
    };
    document.addEventListener('visibilitychange', checkIfVisible);
    // Restored from the back/forward cache, as mobile browsers do when switching back to a tab.
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) check(false);
    });
    // Waiting on the person: go as soon as they leave the field.
    document.addEventListener('focusout', () => window.setTimeout(() => apply(false), 0));

    window.addEventListener('unhandledrejection', (event) => reloadOnChunkError(event.reason));
    window.addEventListener('error', (event) => reloadOnChunkError(event.error));
};

start();

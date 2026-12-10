/** @vitest-environment jsdom */
import { QueryClient } from '@tanstack/react-query';
import { createInstance } from 'i18next';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { UserData } from '@/api/account/types';

vi.mock('i18next-multiload-backend-adapter', () => ({
    default: { type: 'backend', init() {}, read: (_language: string, _namespace: string, done: () => void) => done() },
}));

type BootstrapWindow = Window & { PterodactylUser?: unknown; SiteConfiguration?: unknown };

const user = (language: string) => ({
    uuid: 'user',
    username: 'alex',
    email: 'alex@example.com',
    root_admin: false,
    use_totp: false,
    language,
    updated_at: '2026-01-01T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
});

beforeEach(() => {
    vi.resetModules();
});
afterEach(() => {
    delete (window as BootstrapWindow).PterodactylUser;
    delete (window as BootstrapWindow).SiteConfiguration;
    vi.unstubAllGlobals();
});

// The language picked on the login page is remembered in local storage.
const storage = () => {
    const values = new Map<string, string>();

    vi.stubGlobal('localStorage', {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
    });

    return values;
};

it('starts in the signed-in user language, then the site locale, then English', async () => {
    const { initialLanguage } = await import('@/i18n');

    expect(initialLanguage()).toBe('en');

    (window as BootstrapWindow).SiteConfiguration = { locale: 'zh' };
    expect(initialLanguage()).toBe('zh');

    (window as BootstrapWindow).PterodactylUser = user('en');
    expect(initialLanguage()).toBe('en');

    // Only the bundled languages are offered; anything else falls through to the next source.
    (window as BootstrapWindow).PterodactylUser = user('de');
    expect(initialLanguage()).toBe('zh');

    // The language picked on the login page comes before the site locale.
    storage().set('panel:language', 'en');
    expect(initialLanguage()).toBe('en');
});

it('follows language changes of the cached current user', async () => {
    (window as BootstrapWindow).PterodactylUser = user('en');
    const stored = storage();
    const { followCurrentUserLanguage } = await import('@/i18n');
    const { currentUserQueryKey, currentUserQueryOptions, setCurrentUserQueryData } =
        await import('@/api/account/queries');
    const instance = createInstance();

    await instance.init({ lng: 'en', resources: {} });
    const client = new QueryClient();
    const stop = followCurrentUserLanguage(client, instance);

    await client.ensureQueryData(currentUserQueryOptions());
    expect(instance.language).toBe('en');

    // Interface text is resolved once per page load, so a change is remembered and the page reloads.
    setCurrentUserQueryData(client, { language: 'zh' });
    await vi.waitFor(() => expect(stored.get('panel:language')).toBe('zh'));

    stored.clear();
    client.setQueryData<Pick<UserData, 'language'>>(['unrelated'], { language: 'en' });
    expect(stored.get('panel:language')).toBeUndefined();
    expect(client.getQueryData<UserData>(currentUserQueryKey)?.language).toBe('zh');

    stop();
    setCurrentUserQueryData(client, { language: 'zh' });
    expect(stored.get('panel:language')).toBeUndefined();
    client.clear();
});

it('adds the revision of an extension to the URL of its translations only', async () => {
    (window as BootstrapWindow).SiteConfiguration = {
        extensions: [
            { id: 'notes', entry: '/notes.js', translations: 'a1b2' },
            { id: 'plain', entry: '/plain.js', translations: null },
        ],
    };
    const { localeLoadPath } = await import('@/i18n');
    const core = '/locales/locale.json?locale={{lng}}&namespace={{ns}}';

    expect(localeLoadPath(['ext-notes::messages'])).toBe(`${core}&revision=a1b2`);
    expect(localeLoadPath(['strings'])).toBe(core);
    expect(localeLoadPath(['ext-plain::messages'])).toBe(core);
    expect(localeLoadPath(['ext-missing::messages'])).toBe(core);
    // One request for several namespaces has no single revision to carry.
    expect(localeLoadPath(['ext-notes::messages', 'strings'])).toBe(core);
});

import '@testing-library/jest-dom/vitest';
import i18next from 'i18next';
import { classicSkins } from '@/themes/classic/skins';
import { registerSkins } from '@/themes/skins';

// Components import '@/i18n' for `__`, which initialises react-i18next over the HTTP backend. Tests run
// without a backend, so render translations from their keys instead of suspending on namespaces that never
// load (init keeps options set beforehand).
i18next.options.react = { ...i18next.options.react, useSuspense: false };

// The panel registers classic before its first render; components under test render without booting.
registerSkins('classic', classicSkins);

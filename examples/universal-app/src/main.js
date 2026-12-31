import { version } from '../../../package.json';
import { debug } from './debug.js';
import { StrictMode, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { catalogText } from './catalog-text.js';
import { createInterfaceText } from './i18n.js';
import { applySettings, initialSettings, settingsSchema } from './settings.js';
import { defaultStorage, loadSavedStandards } from './saved-standards.js';
import './styles.css';
import './targets.css';

// The standards one saved are languages too: register them first.
const storage = defaultStorage();
for (const failed of loadSavedStandards(storage)) {
  console.warn(`The standard ${failed.id} could not be read: ${failed.error}`);
}

// Paint the settings (from a shared link or the storage) before rendering.
const schema = settingsSchema(createInterfaceText(catalogText, 'en').t);
const settings = initialSettings(schema, {
  storage,
  hash: globalThis.location?.hash ?? '',
});
applySettings(schema, settings).catch((error) => console.warn(error));

createRoot(document.getElementById('root')).render(
  h(StrictMode, null, h(App, { initialSettings: settings }))
);

// Pages uses an absolute base even on language-specific landing pages.
// Local development, Electron and Capacitor keep their own asset loading.
if (
  import.meta.env.PROD &&
  import.meta.env.BASE_URL.startsWith('/') &&
  globalThis.location.protocol === 'https:' &&
  globalThis.navigator.serviceWorker
) {
  const workers = globalThis.navigator.serviceWorker;
  const cold = !workers.controller;
  workers
    .register(`${import.meta.env.BASE_URL}asset-cache.js?v=${version}`, {
      type: 'module',
    })
    .then(async () => {
      if (cold) {
        const { active } = await workers.ready;
        active?.postMessage({
          assets: globalThis.performance
            .getEntriesByType('resource')
            .map((entry) => entry.name)
            .filter((url) =>
              url.startsWith(
                new URL(
                  `${import.meta.env.BASE_URL}assets/`,
                  globalThis.location.href
                ).href
              )
            ),
        });
      }
    })
    .catch((error) => debug('cache', 'Service worker unavailable', error));
}

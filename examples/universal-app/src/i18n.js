// The interface text in every interface language: catalogs written in Links
// Notation (src/locales/*.lino) and read with @link-foundation/ui-i18n.

import { createLocalizer, readCatalogs } from '@link-foundation/ui-i18n';

import { naturalLanguage } from '../../../js/src/natural/catalog.js';
import { wikidataLanguageCodes } from '../../../js/src/natural/standards.js';
import { baseNaturalLanguageIds } from '../../../js/src/natural/variants.js';

// Use the same names and language codes as the translation picker.
export const localeNames = Object.fromEntries(
  baseNaturalLanguageIds().map((id) => [
    wikidataLanguageCodes[id],
    naturalLanguage(id)['native-label'],
  ])
);
export const interfaceLocales = Object.keys(localeNames);

const panelKeys = [
  'preset',
  'custom',
  'peek',
  'changes',
  'copyText',
  'copied',
  'copyFallback',
  'invalid',
  'applied',
  'import',
  'readError',
  'export',
  'shareError',
  'lookName',
  'saveLook',
  'copyLooks',
  'emptyLooks',
  'applyLook',
  'updateLook',
  'renameLook',
  'deleteLook',
  'beforeLink',
  'defaultLook',
  'looksError',
  'value',
  'number',
  'increment',
  'decrement',
  'rejected',

  'settings',
  'close',
  'search',
  'randomize',
  'resetAll',
  'confirmReset',
  'share',
  'copyChanges',
  'pasteChanges',
  'reset',
  'changed',
  'count',
];

// The locale to show: the one chosen in the settings, or the first browser
// language the interface is written in.
export function interfaceLocale(choice, browserLanguages = []) {
  for (const language of [choice, ...browserLanguages]) {
    const tag = String(language).toLowerCase().split('-')[0];
    const code = { fil: 'tl', iw: 'he', in: 'id' }[tag] ?? tag;
    if (interfaceLocales.includes(code)) {
      return code;
    }
  }
  return 'en';
}

// Reuse the parsed dictionaries while switching languages.
let cachedSource;
let catalogs;

// { locale, direction, t(key, params), panelMessages }
export function createInterfaceText(catalogText, locale) {
  if (catalogText !== cachedSource) {
    catalogs = readCatalogs(catalogText);
    cachedSource = catalogText;
  }
  const localizer = createLocalizer({
    catalogs,
    languages: [locale],
    defaultLocale: 'en',
  });
  localizer.setLocale(locale);
  const t = (key, params = {}) =>
    localizer.text({ type: 'message', key, params });
  return {
    locale: localizer.locale(),
    direction: localizer.direction(),
    t,
    // Messages of the settings panel (ui-components), with parameters.
    panelMessages: Object.fromEntries(
      panelKeys.map((key) => [key, (params) => t(`panel.${key}`, params)])
    ),
  };
}

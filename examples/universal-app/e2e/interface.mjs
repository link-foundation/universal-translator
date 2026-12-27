import { createGrammarTranslator } from '../../../js/src/translator.js';
import { languageEntries, localizedEntries } from '../src/languages.js';
// Check the actual dictionaries before the localizer can fall back to English.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readCatalogs } from '@link-foundation/ui-i18n';
import {
  createInterfaceText,
  interfaceLocale,
  interfaceLocales,
  localeNames,
} from '../src/i18n.js';
import { exampleKinds } from '../src/examples.js';
import { settingsSchema } from '../src/settings.js';
import { ruleCount, stages, toRows, toRules } from '../src/RulesEditor.js';
import {
  formatRules,
  readRules,
} from '../../../js/src/translation/rules-notation.js';
import { modes } from '../src/Options.js';

const locales = new URL('../src/locales/', import.meta.url);
const source = readdirSync(locales)
  .filter((name) => name.endsWith('.lino'))
  .map((name) => readFileSync(new URL(name, locales), 'utf8'))
  .join('\n');
const catalogs = readCatalogs(source);
const params = (value) => (value.match(/\{[^{}]+\}/gu) ?? []).sort();

it('lists the name of every interface catalog', () => {
  assert.deepEqual([...interfaceLocales].sort(), Object.keys(catalogs).sort());
  assert.deepEqual(
    Object.keys(localeNames).sort(),
    Object.keys(catalogs).sort()
  );
});

it('defines the literal message keys used by the app', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const name of readdirSync(dir).filter((file) => file.endsWith('.js'))) {
    const code = readFileSync(new URL(name, dir), 'utf8');
    for (const [, key] of code.matchAll(/\bt\('([\w.-]+)'/gu)) {
      assert.ok(catalogs.en[key], `${name}: ${key}`);
    }
  }
});

it('falls back to an available interface when a preference is missing', () => {
  assert.equal(interfaceLocale('xx', ['xx', 'pt']), 'pt');
  assert.equal(interfaceLocale('he', ['pt']), 'he');
  assert.equal(interfaceLocale('auto', ['xx']), 'en');
  assert.equal(interfaceLocale('auto', ['fil']), 'tl');
  assert.equal(interfaceLocale('iw'), 'he');
  assert.equal(interfaceLocale('in'), 'id');
});

for (const locale of interfaceLocales) {
  it(`keeps every interface key and placeholder in ${locale}`, () => {
    const messages = catalogs[locale];
    const { t, panelMessages, direction } = createInterfaceText(source, locale);
    const field = settingsSchema(t).fields.get('locale');
    assert.deepEqual(field.options, ['auto', ...interfaceLocales]);
    assert.deepEqual(
      field.props['option-labels'].slice(1),
      Object.entries(localeNames)
    );
    assert.equal(field.label, messages['settings.locale']);
    assert.ok(localeNames[locale]?.trim());
    assert.equal(interfaceLocale(locale, ['en']), locale);
    assert.equal(interfaceLocale('auto', [locale.toUpperCase()]), locale);
    assert.equal(
      direction,
      ['he', 'ar', 'fa', 'ur'].includes(locale) ? 'rtl' : 'ltr'
    );
    assert.deepEqual(
      Object.keys(messages).sort(),
      Object.keys(catalogs.en).sort()
    );
    for (const [key, value] of Object.entries(messages)) {
      assert.ok(value.trim(), key);
      assert.deepEqual(params(value), params(catalogs.en[key]), key);
    }
    for (const key of [
      ...exampleKinds.map((kind) => `examples.${kind}`),
      ...modes.map((mode) => `options.${mode}`),
      ...Object.keys(panelMessages).map((key) => `panel.${key}`),
    ]) {
      assert.ok(messages[key], key);
    }
    for (const mode of modes) {
      const key = `options.${mode}`;
      assert.equal(t(key), messages[key]);
    }
  });
}

it('offers every natural language under its localized and native names without changing the example order', () => {
  const entries = languageEntries(createGrammarTranslator());
  for (const locale of interfaceLocales) {
    const localized = localizedEntries(entries, locale);
    assert.deepEqual(
      localized.map(({ id }) => id),
      entries.map(({ id }) => id)
    );
    for (const entry of localized.filter(({ group }) => group === 'natural')) {
      assert.ok(entry.option.includes(entry.nativeLabel), entry.id);
      assert.ok(entry.option.includes(entry.label), entry.id);
    }
  }
  const spanish = localizedEntries(entries, 'es').find(
    ({ id }) => id === 'german'
  );
  assert.match(spanish.option, /alemán.*Deutsch/iu);
});

it('keeps mixed rule sets when editing Meta rows and exporting Links Notation', () => {
  const call = {
    concept: 'Call',
    field: 'callee',
    find: 'log',
    replace: 'console.log',
  };
  const rules = {
    source: [{ find: 'x', replace: 'a', regex: true }],
    templates: { english: { print: ['Say {value}.'] } },
    parsed: [{ ...call, language: 'javascript' }],
    generalized: [call],
    names: [{ find: 'a', replace: 'b' }],
    adapted: [{ ...call, language: 'python' }],
    output: [{ find: 'b', replace: 'c', regex: true }],
  };
  assert.deepEqual(stages, Object.keys(rules));
  const rows = toRows(readRules(formatRules(rules)));
  rows.parsed.push({ concept: 'Call', field: 'callee', find: 'unfinished' });
  assert.equal(ruleCount(rows), 7);
  assert.deepEqual(toRules(rows), rules);
  rows.generalized[0].replace = 'print-line';
  const edited = toRules(rows);
  assert.deepEqual(readRules(formatRules(edited)), {
    ...rules,
    generalized: [{ ...call, replace: 'print-line' }],
  });
});

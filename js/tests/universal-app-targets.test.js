import { describe, it, expect } from 'test-anywhere';
import { existsSync, readFileSync } from 'node:fs';
import { createGrammarTranslator } from '../src/translator.js';
import { renderPages } from '../../examples/universal-app/landing-pages.js';
import { languageEntries } from '../../examples/universal-app/src/languages.js';
import {
  targetPage,
  targetPath,
} from '../../examples/universal-app/src/targets.js';

const root = 'examples/universal-app';
const origin = 'https://link-foundation.github.io/universal-translator/';
const template = readFileSync(`${root}/index.html`, 'utf8').replace(
  '/src/main.js',
  './assets/main.js'
);
const entries = languageEntries(createGrammarTranslator());

describe('static target pages', () => {
  it('resolves known target URLs with and without trailing slashes', () => {
    for (const suffix of ['', '/', '/index.html']) {
      const target = targetPage(
        entries,
        `/universal-translator/to/blood${suffix}`
      );
      expect(target.id).toBe('blood');
      expect(target.root).toBe('/universal-translator/');
    }
    for (const path of [
      '/',
      '/to/not-a-target',
      '/to/rust/other',
      '/to/constructor',
    ]) {
      expect(targetPage(entries, path)).toBe(undefined);
    }
  });

  it('publishes metadata, working local art and a real example for each target', () => {
    const pages = renderPages(template, origin);
    expect(pages.size).toBe(entries.length + 1);
    for (const entry of entries) {
      const path = targetPath(entry.id);
      const html = pages.get(path);
      expect(pages.get('')).toContain(`href="${path}"`);
      expect(html).toContain(`rel="canonical" href="${origin + path}"`);
      expect(html).toContain('src="../../assets/main.js"');
      expect(html).toContain('property="og:description"');
      expect(html.match(/<meta\s+name="description"/gu).length).toBe(1);
      expect(html).toContain('<pre><code>console.log(42);');
      const data = JSON.parse(
        html.match(/application\/ld\+json">([^<]+)</u)[1]
      );
      expect(data.url).toBe(origin + path);
      expect(data.name).toContain(entry.label);
      const brand = targetPage(entries, `/${path}`);
      if (entry.group !== 'natural') {
        expect(/^#[0-9a-f]{6}$/iu.test(brand.color)).toBe(true);
        expect(existsSync(`${root}/public/${brand.image}`)).toBe(true);
      }
    }
  });
});

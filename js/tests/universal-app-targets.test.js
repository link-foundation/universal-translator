import { describe, it, expect } from 'test-anywhere';
import { readFileSync, readdirSync } from 'node:fs';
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
    const images = new Set();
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
      expect(html).toContain(`data-target="${entry.id}"`);
      expect(html).toContain(`style="--brand:${brand.color}"`);
      expect(html).toContain(`name="theme-color" content="${brand.color}"`);
      expect(html.match(/<section class="panel">/gu).length).toBe(4);
      expect(html).toContain('<h2>Typed meta language</h2>');
      expect(html).toContain('call print-line');
      expect(html).toContain('concrete-syntax');
      expect(html).toContain('<h2>Output</h2><pre><code>42</code>');
      expect(html.includes('<pre><code></code>')).toBe(false);
      if (entry.group === 'natural') {
        if (entry.nativeLabel !== entry.label) {
          expect(html).toContain(
            `<bdi class="endonym">${entry.nativeLabel}</bdi>`
          );
        }
        expect(html).toContain(`class="brand-mark">${brand.mark}</span>`);
      } else {
        expect(html).toContain(`rel="icon" href="../../${brand.image}"`);
        expect(html).toContain(`src="../../${brand.image}"`);
        expect(data.image).toBe(origin + brand.image);
        expect(/^#[0-9a-f]{6}$/iu.test(brand.color)).toBe(true);
        images.add(brand.image);
        const file = readFileSync(`${root}/public/${brand.image}`);
        if (brand.image.endsWith('.svg')) {
          const svg = file.toString();
          expect(svg.includes('<svg')).toBe(true);
          expect(/<(?:script|foreignObject)\b|href="(?!#)/iu.test(svg)).toBe(
            false
          );
        } else {
          expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
        }
      }
    }
    const shipped = readdirSync(`${root}/public/brands`)
      .filter((name) => /\.(?:png|svg)$/u.test(name))
      .map((name) => `brands/${name}`);
    expect([...images].sort()).toEqual(shipped.sort());
  });
});

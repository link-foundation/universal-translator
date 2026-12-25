import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import {
  exampleParts,
  writeExamplePart,
  randomExample,
} from '../../examples/universal-app/src/examples.js';

const dir = new URL('../../examples/programs/', import.meta.url);
const programs = Object.fromEntries(
  readdirSync(dir)
    .filter((name) => name.endsWith('.js'))
    .map((name) => [name, readFileSync(new URL(name, dir), 'utf8')])
);
const t = createTranslator();
for (const [name, source] of Object.entries(programs)) {
  it(`translates every selectable part of ${name} on its own`, () => {
    const meta = t.toMeta(source, 'javascript');
    for (const kind of ['Function', 'Statement', 'Expression']) {
      const parts = exampleParts(meta, kind);
      if (kind !== 'Function') {
        expect(parts.length > 0).toBe(true);
      }
      for (const part of parts) {
        const text = writeExamplePart(t, meta, kind, part);
        const result = t.translateFragment(text, 'javascript', 'python');
        expect(result.trim().length > 0).toBe(true);
        expect(result).not.toContain('untranslated');
      }
    }
  });
}
it('keeps the language-page target when picking expressions', () => {
  const example = randomExample(t, {
    programs,
    languages: ['javascript', 'rust'],
    kind: 'Expression',
    target: 'rust',
    random: () => 0,
  });
  expect(example.to).toBe('rust');
  expect(example.source.endsWith(';')).toBe(false);
});

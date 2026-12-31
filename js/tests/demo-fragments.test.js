import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import {
  exampleKinds,
  exampleParts,
  writeExamplePart,
  randomExample,
} from '../../examples/universal-app/src/examples.js';
import {
  defaultChoices,
  languageEntries,
} from '../../examples/universal-app/src/languages.js';

const dir = new URL('../../examples/programs/', import.meta.url);
const programs = Object.fromEntries(
  readdirSync(dir)
    .filter((name) => name.endsWith('.js'))
    .map((name) => [name, readFileSync(new URL(name, dir), 'utf8')])
);
const t = createTranslator();
it('keeps Statement last and offers expressions without a duplicate Sentence', () => {
  expect(exampleKinds).toEqual([
    'Program',
    'Function',
    'Expression',
    'Statement',
  ]);
});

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
it('keeps Unicode operations and a nested return in result-variable languages', () => {
  const meta = t.toMeta(programs['palindrome-detection.js'], 'javascript');
  const loop = exampleParts(meta, 'Statement').find(
    (part) => part.kind === 'CountingLoop'
  );
  const input = writeExamplePart(t, meta, 'Statement', loop);
  for (const to of ['fortran', 'matlab']) {
    const text = t.translateFragment(input, 'javascript', to);
    expect(t.translateFragment(text, to, 'javascript')).toBe(
      t.translateFragment(input, 'javascript', 'javascript')
    );
  }
});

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

it('keeps all four example buttons usable on every locked page after an incompatible draw', () => {
  const entries = languageEntries(t);
  const languages = defaultChoices(entries);
  for (const { id: target, machine } of entries) {
    for (const kind of exampleKinds) {
      const example = randomExample(t, {
        programs: { incomplete: 'function incomplete(' },
        languages,
        kind,
        target,
        random: () => 0.25,
        attempts: 1,
      });
      expect(example?.to).toBe(target);
      expect(example.from === target).toBe(false);
      expect(example.fragment).toBe(kind !== 'Program' && !machine);
      const output = t.translatePartial(example.source, example.from, target, {
        fragment: example.fragment,
      });
      expect(output.errors).toEqual([]);
      expect(output.complete).toBe(true);
      expect(output.text.trim().length > 0).toBe(true);
    }
  }
});

it('retries an isolated operand with no declaration even on an unlocked page', () => {
  const example = randomExample(t, {
    programs: { unbound: 'console.log(divisor);' },
    languages: ['javascript', 'python'],
    kind: 'Expression',
    random: () => 0,
    attempts: 1,
  });
  expect(example.task).toBe('addition');
  expect(example.source.includes('divisor')).toBe(false);
});

it('keeps translating when a fallback cannot be formed for a pair', () => {
  const example = randomExample(t, {
    programs: { invalid: 'function f(' },
    languages: ['javascript'],
    target: 'unknown',
    kind: 'Expression',
    attempts: 1,
  });
  expect(example).toBe(undefined);
});

it('keeps standalone expressions in Bash and SQL after an incompatible draw', () => {
  for (const target of ['bash', 'sql']) {
    const example = randomExample(t, {
      programs: { incomplete: 'function incomplete(' },
      languages: ['javascript', target],
      target,
      kind: 'Expression',
      attempts: 1,
      random: () => 0.25,
    });
    expect(example.source).toBe('3 + 3');
    for (const view of example.views) {
      expect(view.program.main.statements[0].kind).toBe('Evaluate');
    }
  }
});

it('keeps the SQL Function fallback free of a top-level call', () => {
  const example = randomExample(t, {
    programs: { output: 'console.log(1);' },
    languages: ['javascript', 'sql'],
    target: 'sql',
    kind: 'Function',
    attempts: 1,
    random: () => 0.06,
  });
  expect(example.task).toBe('addition');
  for (const { program } of example.views) {
    expect(program.functions.length).toBe(1);
    expect(program.main.statements.length).toBe(0);
  }
});

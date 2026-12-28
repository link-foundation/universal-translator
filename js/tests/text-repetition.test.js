import { translationOnly } from './translation-only.js';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import cases from '../../data/text-repetition-cases.json' with { type: 'json' };
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';

const translator = createTranslator();
function expectOutput(source, expected) {
  if (translationOnly) {
    return;
  }
  expect(
    execFileSync('node', ['--input-type=module'], {
      input: source,
      encoding: 'utf8',
    })
  ).toBe(expected);
}

describe('Python text repetition', () => {
  for (const { name, source, stdout } of cases) {
    it(`preserves ${name}`, () => {
      const meta = translator.toMeta(source, 'python');
      if (!translationOnly) {
        expect(
          execFileSync('python3', ['-c', source], { encoding: 'utf8' })
        ).toBe(stdout);
      }
      expectOutput(
        translator.translate(source, 'python', 'javascript'),
        stdout
      );
      for (const target of ['python', 'rust', 'cpp', 'english']) {
        const written = translator.translate(source, 'python', target);
        const recursive = translator.translate(written, target, 'javascript');
        // C++ retains explicit operand sequencing until adaptation to an
        // ordered language removes its verified private temporaries.
        expect(
          meaningDifference(meta, translator.toMeta(recursive, 'javascript'))
        ).toBe(undefined);
        expectOutput(recursive, stdout);
      }
    });
  }
  it('preserves the independent example and its own ontology', () => {
    const source = readFileSync(
      new URL(
        '../../examples/programs/independent/repeat-a-string.py',
        import.meta.url
      ),
      'utf8'
    );
    const reference = readFileSync(
      new URL('../../examples/programs/repeat-a-string.js', import.meta.url),
      'utf8'
    );
    const meta = translator.toMeta(source, 'python');
    const stdout = translationOnly
      ? undefined
      : execFileSync('node', ['--input-type=module'], {
          input: reference,
          encoding: 'utf8',
        });
    if (!translationOnly) {
      expect(
        execFileSync('python3', ['-c', source], { encoding: 'utf8' })
      ).toBe(stdout);
    }
    for (const target of ['javascript', 'python', 'rust', 'cpp', 'english']) {
      const written = translator.translate(source, 'python', target);
      const recursive = translator.translate(written, target, 'javascript');
      expect(
        meaningDifference(meta, translator.toMeta(recursive, 'javascript'))
      ).toBe(undefined);
      expectOutput(recursive, stdout);
    }
  });
});

it('preserves sequential typed Rocq bindings with the same name', () => {
  const source = `Definition main : Action unit unit := (
  let word : string := "ha" in
  print_line (show word) ;;
  let word : string := show word ++ show "!" in
  print_line (show word) ;;
  pure tt).

Eval vm_compute in run main.
`;
  const written = translator.translate(source, 'rocq', 'javascript');
  expectOutput(written, 'ha\nha!\n');
  expect(() =>
    translator.toMeta(
      source.replace('string := show word ++ show "!"', 'Z := 7'),
      'rocq'
    )
  ).toThrow('changes type');
});

it('reads back the independent OpenGML repetition loops', () => {
  const { sources, runs } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/2710.json', import.meta.url),
      'utf8'
    )
  );
  // The pinned standalone interpreter predates template strings.
  expect(sources.gml.includes('$"')).toBe(false);
  const written = translator.translate(sources.gml, 'gml', 'javascript');
  expect(
    meaningDifference(
      translator.toMeta(sources.gml, 'gml'),
      translator.toMeta(written, 'javascript')
    )
  ).toBe(undefined);
  expectOutput(written, runs[0].stdout);
});

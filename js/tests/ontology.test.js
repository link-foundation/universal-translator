import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import {
  createTranslator,
  grammarLanguageIds,
  machineTargetIds,
  queryLanguageIds,
} from '../src/index.js';
import {
  fieldSort,
  fieldsOf,
  ontology,
  parentOf,
  reaches,
  termsOf,
  termsUnder,
  unsupportedConcepts,
  unsupportedReason,
  validateOntology,
  validateSupport,
} from '../src/meta/ontology.js';
import { programFiles } from '../../examples/programs/verify-native.mjs';

const translator = createTranslator();
const targets = [
  ...grammarLanguageIds,
  ...queryLanguageIds,
  ...machineTargetIds,
];

describe('the ontology of the meta language', () => {
  it('defines every term by links to other terms', () => {
    expect(validateOntology()).toEqual([]);
    expect(ontology().size).toBeGreaterThan(150);
  });

  it('defines the root term by itself and every other term under it', () => {
    expect(parentOf('concept')).toBe('concept');
    for (const term of ontology().keys()) {
      expect([term, reaches(term, 'concept')]).toEqual([term, true]);
    }
  });

  it('knows the fields of a node kind and what each holds', () => {
    expect(fieldsOf('Block')).toEqual(['statements']);
    expect(fieldSort('Block', 'statements')).toBe('statements');
    expect(fieldSort('Binary', 'operator')).toBe('binary-operator');
    expect(fieldSort('Declaration', 'type')).toBe('type');
    expect(fieldsOf('Function')).toContain('parameters');
    expect(termsUnder('binary-operator')).toContain('floorDivide');
    expect(termsUnder('type')).toContain('array<text>');
  });

  it('covers every term the example programs use', () => {
    const undefinedTerms = new Set();
    for (const { path, language } of programFiles()) {
      if (language !== 'javascript') {
        continue;
      }
      const meta = translator.toMeta(readFileSync(path, 'utf8'), language);
      for (const term of termsOf(meta)) {
        if (!ontology().has(term)) {
          undefinedTerms.add(term);
        }
      }
    }
    expect([...undefinedTerms]).toEqual([]);
  });

  it('derives capabilities from the typed program', () => {
    const meta = translator.toMeta(
      'const half = 7 / 2;\nconsole.log(half);\n',
      'javascript'
    );
    const terms = termsOf(meta);
    expect(terms.has('real-number')).toBe(true);
    expect(terms.has('real-printing')).toBe(true);
    expect(terms.has('unknown-member')).toBe(false);
  });
});

describe('the declared support of the targets', () => {
  it('names only capabilities, targets and groups, each with a reason', () => {
    expect(validateSupport(targets)).toEqual([]);
  });

  it('refuses a real number for a target without real arithmetic', () => {
    const source = 'const half = 7 / 2;\nconsole.log(half);\n';
    expect(unsupportedReason('real-number', 'bash')).toContain('integers');
    expect(unsupportedReason('real-number', 'nasm')).toContain('integers');
    expect(unsupportedReason('real-number', 'python')).toBe(undefined);
    expect(() => translator.translate(source, 'javascript', 'bash')).toThrow(
      'bash does not support real-number'
    );
    expect(translator.translate(source, 'javascript', 'python')).toContain(
      'half = 7 / 2'
    );
  });

  it('lists what a translation would refuse, with the reason', () => {
    const repeat = readFileSync('examples/programs/repeat-a-string.js', 'utf8');
    const declined = (source, to) =>
      translator
        .unsupportedConcepts(source, 'javascript', to)
        .map(({ concept }) => concept);
    // A text built at run time and kept in a variable.
    expect(declined(repeat, 'rust')).toEqual(['text-building']);
    expect(declined(repeat, 'c')).toEqual(['text-building']);
    expect(declined(repeat, 'nasm')).toEqual(['text-variable']);
    expect(declined(repeat, 'python')).toEqual([]);
    expect(declined(repeat, 'lean')).toEqual([]);
    // A declined pair is refused with its reason; a written pair runs.
    expect(() => translator.translate(repeat, 'javascript', 'rust')).toThrow(
      'rust does not support text-building: The writer spells every text as &str'
    );
    expect(translator.translate(repeat, 'javascript', 'lean')).toContain(
      'repeat_ '
    );
    // Real arithmetic is declined where a target has none or prints it
    // differently.
    const temperature = readFileSync(
      'examples/programs/temperature-conversion.js',
      'utf8'
    );
    expect(declined(temperature, 'nasm')).toEqual(['real-number']);
    expect(declined(temperature, 'lean')).toEqual(['real-printing']);
    expect(declined(temperature, 'rust')).toEqual([]);
    expect(declined(temperature, 'c')).toEqual([]);
  });

  it('refuses a member of a declared value no reading resolved', () => {
    const source = 'const stack = [1];\nstack.push(2);\n';
    expect(
      unsupportedConcepts(translator.toMeta(source, 'javascript'), 'python')
    ).toEqual([
      {
        concept: 'unknown-member',
        reason: unsupportedReason('unknown-member', 'python'),
      },
    ]);
    expect(() => translator.translate(source, 'javascript', 'python')).toThrow(
      'python does not support unknown-member'
    );
    // A library call on an undeclared receiver is kept as written.
    expect(
      translator.translate(
        'factory().first(1).second(2);\n',
        'javascript',
        'python'
      )
    ).toContain('factory().first(1).second(2)');
    // A language writes back what was read from it.
    expect(translator.translate(source, 'javascript', 'javascript')).toContain(
      'stack.push(2);'
    );
  });
});

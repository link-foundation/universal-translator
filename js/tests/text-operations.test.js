import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import { createTranslator, termsOf } from '../src/index.js';

const translator = createTranslator();
const native = (source) =>
  execFileSync('node', ['--input-type=module'], {
    input: source,
    encoding: 'utf8',
  });
const read = (task) => readFileSync(`examples/programs/${task}.js`, 'utf8');

const examples = {
  'reverse-a-string': ['text-character-iteration', '\u0301e😀a\n'],
  'string-length': ['text-length', '4\n0\n'],
  substring: ['text-substring', '😀e\u0301\na😀\n\n'],
  'string-comparison': ['text-comparison', '1\n-1\n0\n1\n'],
  'palindrome-detection': ['text-indexing', 'yes\nno\nyes\n'],
  'count-occurrences-of-a-substring': ['text-substring', '2\n2\n0\n'],
};

describe('Unicode scalar text operations', () => {
  for (const [task, [concept, expected]] of Object.entries(examples)) {
    it(`verifies ${task} and reads back its ${concept} capability`, () => {
      const source = read(task);
      expect(native(source)).toBe(expected);
      for (const target of ['python', 'rust', 'cpp', 'english']) {
        const translated = translator.translate(source, 'javascript', target);
        expect(
          termsOf(translator.toMeta(translated, target)).has(concept)
        ).toBe(true);
      }
    });
  }

  it('distinguishes scalar operations on typed text from operations on arrays', () => {
    const source =
      'word = "a😀é"\nitems = [5, 6]\nprint(len(word))\nprint(word[1])\nprint(items[1])\nprint("😀" > "")\n';
    const terms = termsOf(translator.toMeta(source, 'python'));
    for (const term of [
      'text-length',
      'text-indexing',
      'Index',
      'text-comparison',
    ]) {
      expect(terms.has(term)).toBe(true);
    }
    const output = translator.translateFragment(source, 'python', 'javascript');
    expect(native(output)).toBe('4\n😀\n6\ntrue\n');
    expect(
      termsOf(translator.toMeta(output, 'javascript')).has('TextItem')
    ).toBe(true);
  });

  it('keeps native C++ string lengths and byte indexes', () => {
    const source = readFileSync(
      'examples/programs/library/cpp-string-initialization.cpp',
      'utf8'
    );
    const meta = translator.toMeta(source, 'cpp');
    const terms = termsOf(meta);
    expect(terms.has('text-length')).toBe(false);
    expect(terms.has('text-indexing')).toBe(false);
    expect(translator.fromMeta(meta, 'cpp', { from: 'cpp' })).toContain(
      "repeated[1] != '\\0'"
    );
  });

  it('reads back C scalar results that use owned text storage', () => {
    const source = 'word = "a😀é"\nprint(word[1])\n';
    const fragment = translator.translateFragment(source, 'python', 'c');
    expect(fragment).toContain('static const char *ut_text(');
    expect(
      termsOf(translator.parseFragment(fragment, 'c').program).has(
        'text-indexing'
      )
    ).toBe(true);
    for (const target of ['c', 'objc']) {
      const written = translator.translate(
        read('substring'),
        'javascript',
        target
      );
      expect(
        termsOf(translator.toMeta(written, target)).has('text-substring')
      ).toBe(true);
    }
  });

  it('preserves U+0000 where representable and refuses a truncated C literal', () => {
    const source = 'word = "a\\u0000😀"\nprint(len(word))\n';
    expect(native(translator.translate(source, 'python', 'javascript'))).toBe(
      '3\n'
    );
    expect(() => translator.translate(source, 'python', 'c')).toThrow(
      'NUL-terminated'
    );
  });

  it('refuses unsupported targets with specific operation reasons', () => {
    expect(() =>
      translator.translate(read('string-length'), 'javascript', 'nasm')
    ).toThrow('UTF-8 scalar traversal');
    expect(() =>
      translator.translate(read('reverse-a-string'), 'javascript', 'c')
    ).toThrow('no array of owned one-scalar strings');
    expect(() =>
      translator.translate(read('string-length'), 'javascript', 'python@2')
    ).toThrow('no Unicode scalar length lowering');
    expect(() =>
      translator.translate(
        read('reverse-a-string'),
        'javascript',
        'javascript@es5'
      )
    ).toThrow('text-character-iteration');
  });

  it('keeps an ordinary lookalike function as an ordinary call', () => {
    const source =
      '// Universal Translator Unicode scalar operation: ut_scalar_length\nfunction ut_scalar_length(text) {\n  return 7;\n}\nconsole.log(ut_scalar_length("😀"));\n';
    const terms = termsOf(translator.toMeta(source, 'javascript'));
    expect(terms.has('Call')).toBe(true);
    expect(terms.has('text-length')).toBe(false);
  });
});

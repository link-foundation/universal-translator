import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

describe('appending to a function result', () => {
  for (const [language, source] of [
    [
      'javascript',
      'function make() { const a = []; return a; } const xs = make(); xs.push(7);',
    ],
    [
      'python',
      'def make():\n    a = []\n    return a\nxs = make()\nxs.append(7)',
    ],
    [
      'go',
      'func makeList() []int { return []int{1} }\nfunc main() { xs := makeList()\n xs = append(xs, 7) }',
    ],
    [
      'rust',
      'fn make() -> Vec<i64> { let a = vec![1]; return a; } fn main() { let mut xs = make(); xs.push(7); }',
    ],
    [
      'javascript',
      'import { readFileBytes } from "./common-library.mjs";\nconst xs = readFileBytes("bytes.bin"); xs.push(7);',
    ],
  ]) {
    it(`recognizes ${language} growth in ${source.slice(0, 15)}`, () => {
      const target = language === 'python' ? 'javascript' : 'python';
      expect(translator.translate(source, language, target)).toContain(
        language === 'python' ? 'xs.push(7)' : 'xs.append(7)'
      );
    });
  }
  for (const body of [
    'if (true) return [];',
    'return 1;',
    'if (true) return []; return 1;',
    'let a = []; a = 1; return a;',
    'let a = []; if (true) { let a = 1; return a; } return a;',
  ]) {
    it(`leaves an uncertain receiver unresolved for ${body}`, () => {
      expect(() =>
        translator.translate(
          `function make() { ${body} } const xs = make(); xs.push(7);`,
          'javascript',
          'python'
        )
      ).toThrow('does not support unknown-member');
    });
  }
});

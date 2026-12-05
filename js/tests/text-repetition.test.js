import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'test-anywhere';
import cases from '../../data/text-repetition-cases.json' with { type: 'json' };
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
const native = (source) =>
  execFileSync('node', ['--input-type=module'], {
    input: source,
    encoding: 'utf8',
  });

describe('Python text repetition', () => {
  for (const { name, source, stdout } of cases) {
    it(`preserves ${name}`, () => {
      expect(
        execFileSync('python3', ['-c', source], { encoding: 'utf8' })
      ).toBe(stdout);
      expect(native(translator.translate(source, 'python', 'javascript'))).toBe(
        stdout
      );
      for (const target of ['python', 'rust', 'cpp', 'english']) {
        const written = translator.translate(source, 'python', target);
        expect(
          native(translator.translate(written, target, 'javascript'))
        ).toBe(stdout);
      }
    });
  }
});

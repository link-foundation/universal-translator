import { translationOnly } from './translation-only.js';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

describe('Abstract text comparisons in native byte targets', () => {
  for (const [operator, result] of [
    ['==', '1'],
    ['!=', '0'],
  ]) {
    const concrete = translator.toMeta(
      `#include <stdio.h>
int main(void) {
    const char *a = "same";
    const char *b = "same";
    printf("%d\\n", a ${operator} b);
    return 0;
}`,
      'c'
    );
    // Remove the source record to supply only a typed abstract expression.
    const abstract = JSON.parse(JSON.stringify(concrete));
    it(`keeps native pointer ${operator} with retained or explicit C origin`, () => {
      for (const code of [
        translator.fromMeta(concrete, 'c'),
        translator.fromMeta(abstract, 'c', { from: 'c' }),
      ]) {
        expect(code).toContain(`a ${operator} b`);
      }
    });
    for (const target of ['c', 'cpp', 'objc']) {
      it(`round-trips scalar ${operator} through ${target} to Bash`, () => {
        const code = translator.fromMeta(abstract, target);
        expect(code).toContain(`ut_scalar_compare(a, b) ${operator} 0`);
        const read = translator.toMeta(code, target);
        expect(read.main.statements.at(-1).value.left.kind).toBe('TextCompare');
        const bash = translator.translate(code, target, 'bash');
        if (!translationOnly) {
          expect(execFileSync('bash', ['-c', bash], { encoding: 'utf8' })).toBe(
            `${result}\n`
          );
        }
      });
    }
  }
});

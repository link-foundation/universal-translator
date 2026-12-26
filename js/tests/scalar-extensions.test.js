import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';
const translator = createTranslator();
function verify(task, targets) {
  const source = readFileSync(
    new URL(`../../examples/programs/${task}.js`, import.meta.url),
    'utf8'
  );
  const meta = translator.toMeta(source, 'javascript');
  for (const id of targets) {
    const code = translator.fromMeta(meta, id, { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
      undefined
    );
  }
}
it('round trips Unicode scalar runtime operations', () => {
  for (const task of ['string-length', 'substring', 'string-comparison']) {
    verify(task, ['crystal', 'elixir']);
  }
  for (const task of [
    'palindrome-detection',
    'count-occurrences-of-a-substring',
  ]) {
    verify(task, ['crystal']);
  }
});

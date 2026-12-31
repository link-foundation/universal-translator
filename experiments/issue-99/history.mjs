// Focused replay of the whole-real and growing text reports (#23–25).
// This checks generated source and readback without invoking any compilers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extensions } from '../../examples/programs/verify-native.mjs';
import { createTranslator, naturalLanguageIds } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';

const translator = createTranslator();
const read = (path) =>
  readFileSync(
    new URL(`../../examples/programs/${path}`, import.meta.url),
    'utf8'
  );
const repeat = read('repeat-a-string.js');
const meta = translator.toMeta(repeat, 'javascript');
for (const lang of ['c', 'objc', 'pascal', 'ada', 'fortran', 'zig', 'rust']) {
  assert.deepEqual(
    translator.unsupportedConcepts(repeat, 'javascript', lang),
    []
  );
  const code = translator.fromMeta(meta, lang);
  assert.equal(
    code,
    read(`translated/repeat-a-string/repeat-a-string${extensions[lang]}`)
  );
  assert.equal(
    meaningDifference(meta, translator.toMeta(code, lang)),
    undefined,
    lang
  );
  console.log(`PASS repeat-a-string golden and readback in ${lang}`);
}

for (const [lang, source] of [
  ['javascript', 'console.log(9.0);'],
  ['python', 'print(-40.0)'],
]) {
  const program = translator.toMeta(source, lang);
  const profiles = naturalLanguageIds();
  for (const target of profiles) {
    const prose = translator.fromMeta(program, target);
    assert.match(prose, lang === 'javascript' ? /9\.0/u : /-40\.0/u, target);
    assert.equal(
      meaningDifference(program, translator.toMeta(prose, target)),
      undefined,
      target
    );
  }
  console.log(
    `PASS ${lang} whole-real readback in ${profiles.length} natural profiles`
  );
}

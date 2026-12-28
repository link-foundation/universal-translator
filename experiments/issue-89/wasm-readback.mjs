// Assemble each reference translation and exercise the binary reader separately.
import { readFileSync } from 'node:fs';
import wabt from 'wabt';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { referencePrograms } from '../../examples/programs/native-programs.mjs';
import {
  checkedTranslation,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const translator = createTranslator();
const cli = process.env.WASM_RUST_TRANSLATOR;
const rust = cli && rustEngine(cli);
const translationOnly = process.env.UT_TRANSLATION_ONLY === '1';
const assembler = translationOnly ? null : await wabt();
const selected = new Set(process.argv.slice(2));
let passed = 0;
let total = 0;
for (const { task, language: from, path } of referencePrograms()) {
  if (selected.size && !selected.has(task)) {
    continue;
  }
  total++;
  try {
    const source = readFileSync(path, 'utf8');
    const wat = translator.translate(source, from, 'wat');
    if (translationOnly) {
      if (
        !wat.trim() ||
        (rust && !rust.translate(source, from, 'wat').trim())
      ) {
        throw new Error('Empty WAT translation');
      }
      passed++;
      continue;
    }
    const module = assembler.parseWat(`${task}.wat`, wat);
    try {
      module.validate();
      const bytes = Buffer.from(module.toBinary({}).buffer);
      const result = checkEquivalence(translator, {
        source: bytes,
        from: 'wasm',
        to: 'javascript',
      });
      if (!result.equivalent) {
        throw Error(JSON.stringify(result.differences[0]));
      }
      // Feed both readers identical bytes. Require the Rust CLI to verify
      // its translation before accepting the JavaScript that it returns.
      if (rust) {
        const translation = checkedTranslation(
          rust,
          bytes,
          'wasm',
          'javascript'
        );
        const cross = checkEquivalence(translator, {
          source: bytes,
          from: 'wasm',
          to: 'javascript',
          translation,
        });
        if (!cross.equivalent) {
          throw Error(
            `Rust output differs: ${JSON.stringify(cross.differences[0])}`
          );
        }
      }
      passed++;
    } finally {
      module.destroy();
    }
  } catch (error) {
    const detail = error.stderr?.toString().trim() || error.message;
    console.error(task, detail.split('\n')[0].slice(0, 240));
  }
}
console.log(
  'Verified',
  passed,
  'of',
  total,
  rust ? 'with both readers' : 'with JavaScript'
);
if (!total || passed !== total) {
  process.exitCode = 1;
}

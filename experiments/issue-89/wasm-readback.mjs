// Assemble each reference translation and exercise the binary reader separately.
import { readFileSync } from 'node:fs';
import wabt from 'wabt';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { referencePrograms } from '../../examples/programs/native-programs.mjs';

const translator = createTranslator();
const assembler = await wabt();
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
    const module = assembler.parseWat(`${task}.wat`, wat);
    try {
      module.validate();
      const bytes = module.toBinary({}).buffer;
      const result = checkEquivalence(translator, {
        source: bytes,
        from: 'wasm',
        to: 'javascript',
      });
      if (!result.equivalent) {
        throw Error(JSON.stringify(result.differences[0]));
      }
      passed++;
    } finally {
      module.destroy();
    }
  } catch (error) {
    console.error(task, error.message.split('\n')[0].slice(0, 160));
  }
}
console.log('Verified', passed, 'of', total);
if (!total || passed !== total) {
  process.exitCode = 1;
}

// Compare readback against the default route, counting refusals separately.
import { readFileSync } from 'node:fs';
import { createTranslator, commonLibraryAccess } from '../../js/src/index.js';
const translator = createTranslator();
const counts = {};
for (const name of ['temperature-conversion', 'real-array']) {
  const source = readFileSync(`examples/programs/${name}.js`, 'utf8');
  for (const target of Object.keys(commonLibraryAccess)) {
    let result = 'plain refusal';
    let detail = '';
    try {
      const plain = translator.translate(source, 'javascript', target);
      const expected = translator.translate(plain, target, 'javascript');
      result = 'library refusal';
      const output = translator.translate(source, 'javascript', target, {
        commonLibrary: true,
      });
      if (process.env.UT_LIBRARY_TRACE === target) {
        console.log(output);
      }
      result = 'readback refusal';
      const actual = translator.translate(output, target, 'javascript');
      result = actual === expected ? 'matched' : 'mismatch';
      if (process.env.UT_LIBRARY_TRACE === target) {
        console.log(expected, actual);
      }
    } catch (error) {
      detail = error.message.slice(0, 130);
    }
    counts[result] = (counts[result] ?? 0) + 1;
    if (result !== 'matched') {
      console.log(name, target, result, detail);
      process.exitCode = 1;
    }
  }
}
console.log(JSON.stringify(counts));

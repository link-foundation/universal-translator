// Compare partial editor translations to the same writer with target layout.
import { createTranslator } from '../../js/src/index.js';
import { profileIds } from '../../scripts/parity/profiles.mjs';
import { readFileSync, readdirSync } from 'node:fs';
const translator = createTranslator();
const directory = new URL('../../examples/programs/', import.meta.url);
const cases = process.argv.includes('--demo')
  ? readdirSync(directory)
      .filter((s) => s.endsWith('.js'))
      .map((s) => [s, readFileSync(new URL(s, directory), 'utf8')])
  : [
      [
        'locals',
        'function scaleValue(inputValue) {\n    const innerValue = inputValue * 2;\n    return innerValue;\n}\nconst firstValue = 42;\nconst lastValue = scaleValue(firstValue);\nconsole.log(lastValue);\n',
      ],
      [
        'compact',
        'function scale(x){\n  return x*2;\n}\nconsole.log(scale(21));\n',
      ],
      ['simple', 'const value = 2;\nconsole.log(value);\n'],
    ];
const requested = process.argv.slice(2).filter((s) => !s.startsWith('--'));
let total = 0;
let failed = 0;
for (const id of requested.length
  ? requested
  : profileIds(translator.languages())) {
  for (const [label, source] of cases) {
    let canonical;
    for (const options of [{ layout: 'target' }, {}, { indent: 3 }]) {
      total++;
      try {
        const result = translator.translatePartial(
          source,
          'javascript',
          id,
          options
        );
        if (result.errors.length) {
          throw new Error(result.errors[0].message);
        }
        canonical ??= result.text.split('\n');
        try {
          translator.toMeta(result.text, id);
        } catch (e) {
          const lines = result.text.split('\n');
          const index = canonical.findIndex((s, i) => lines[i] !== s);
          console.error(
            id,
            label,
            JSON.stringify(options),
            'line',
            index + 1,
            JSON.stringify(canonical[index]?.slice(0, 90)),
            '->',
            JSON.stringify(lines[index]?.slice(0, 90)),
            e.message.split('\n')[0].slice(0, 100)
          );
          failed++;
        }
      } catch (e) {
        console.error(
          id,
          label,
          JSON.stringify(options),
          'failed to write',
          e.message.split('\n')[0].slice(0, 100)
        );
        failed++;
      }
    }
  }
}
console.log(total - failed, '/', total, 'readbacks');
if (failed) {
  process.exitCode = 1;
}

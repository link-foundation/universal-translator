// Check independent role styles through each target reader, including editions.
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { createTranslator } from '../../js/src/index.js';
import { profileIds } from '../../scripts/parity/profiles.mjs';

const translator = createTranslator();
const styles = {
  camel: ['addOne', 'inputValue', 'valueHere'],
  pascal: ['AddOne', 'InputValue', 'ValueHere'],
  ada: ['Add_One', 'Input_Value', 'Value_Here'],
  snake: ['add_one', 'input_value', 'value_here'],
  'screaming-snake': ['ADD_ONE', 'INPUT_VALUE', 'VALUE_HERE'],
};
const source = [
  'function addOne(inputValue) {',
  '  return inputValue + 1;',
  '}',
  'const valueHere = addOne(2);',
  'console.log(valueHere);',
  '',
].join('\n');
const failures = [];
let total = 0;
const requested = process.argv.slice(2);
const targets = requested.length
  ? requested
  : profileIds(translator.languages());
for (const target of targets) {
  if (target.split('@')[0] === 'sql') {
    // The SQLite reader requires its canonical internal state column names.
    continue;
  }
  for (const [functionNaming, [name]] of Object.entries(styles)) {
    for (const [variableNaming, [, input, value]] of Object.entries(styles)) {
      total++;
      try {
        const result = translator.translate(source, 'javascript', target, {
          functionNaming,
          variableNaming,
          allOrNothing: true,
        });
        for (const part of [name, input, value]) {
          assert.ok(result.includes(part), `missing ${part}`);
        }
        const back = translator.translate(result, target, 'javascript', {
          allOrNothing: true,
        });
        const out = [];
        runInNewContext(back, { console: { log: (n) => out.push(n) } });
        assert.deepEqual(out, [3]);
      } catch (error) {
        failures.push([
          target,
          functionNaming,
          variableNaming,
          error.message.split('\n')[0],
        ]);
      }
    }
  }
}
for (const failure of failures) {
  console.error(...failure);
}
console.log(`${total - failures.length}/${total} verified`);
if (failures.length) {
  process.exitCode = 1;
}

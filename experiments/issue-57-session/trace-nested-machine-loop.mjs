import { readFileSync } from 'node:fs';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { machineTargetIds } from '../../js/src/formal/machine.js';
import { readNasm } from '../../js/src/formal/machine-reader.js';

const test = readFileSync(
  new URL('../../js/tests/lifting.test.js', import.meta.url),
  'utf8'
);
const fixture = test.match(/^const conditions = `([\s\S]*?)\n`;/m)?.[1];
if (fixture === undefined) {
  throw new Error(
    'The conditions fixture in lifting.test.js could not be found'
  );
}
const source = fixture.replaceAll('\\`', '`').replaceAll('\\${', '${');
const translator = createGrammarTranslator();
for (const target of process.argv.length > 2
  ? process.argv.slice(2)
  : machineTargetIds) {
  console.log(`${target}: lower`);
  const lowered = translator.translate(source, 'javascript', target);
  if (target === 'nasm' && process.env.UT_TRACE_MACHINE_INSTRUCTIONS === '1') {
    readNasm(lowered).main.code.forEach((instruction, index) => {
      console.log(index, ...instruction);
    });
  }
  console.log(`${target}: lift`);
  const lifted = translator.translate(lowered, target, 'javascript');
  console.log(lifted);
  console.log(`${target}: lower again`);
  const restored = translator.translate(lifted, 'javascript', target);
  console.log(`${target}: ${restored === lowered ? 'same' : 'different'}`);
}

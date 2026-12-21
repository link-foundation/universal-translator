import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [rust, requestedTargets, option] = process.argv.slice(2);
const fragment = option === '--nul' ? 'café {raw}\0!' : 'café {raw}';
const targets = (
  requestedTargets ??
  'javascript,typescript,python,java,kotlin,scala,groovy,csharp,vb,nim,d,dart,rust'
).split(',');
const test = {
  source: [
    'console.log("out");',
    'console.error("Goodbye, World!");',
    `process.stderr.write(${JSON.stringify(fragment)});`,
  ].join('\n'),
  runs: [{ stdout: 'out\n', stderr: `Goodbye, World!\n${fragment}` }],
};
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
for (const engine of engines) {
  for (const target of targets) {
    try {
      verifyPair(test, target, engine, observeProgram);
      console.log(`PASS ${engine.name} ${target}`);
    } catch (error) {
      console.error(`FAIL ${engine.name} ${target}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

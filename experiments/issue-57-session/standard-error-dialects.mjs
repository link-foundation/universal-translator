import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [rust] = process.argv.slice(2);
const test = {
  source: [
    'process.stdout.write("out");',
    'console.error("err");',
    'process.stderr.write("café \'raw\'%\\\\n");',
  ].join('\n'),
  runs: [{ stdout: 'out', stderr: "err\ncafé 'raw'%\\n" }],
};

for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  for (const target of ['ada', 'bash', 'matlab']) {
    verifyPair(test, target, engine);
    console.log(`PASS ${engine.name} ${target}`);
  }
}

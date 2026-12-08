import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [rust, requestedTargets = 'ada,bash,matlab'] = process.argv.slice(2);
const test = {
  source: [
    'process.stdout.write("out");',
    'console.error("err");',
    'process.stderr.write("café \'raw\'% \\"text\\" \\\\n");',
  ].join('\n'),
  runs: [{ stdout: 'out', stderr: 'err\ncafé \'raw\'% "text" \\n' }],
};

for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  for (const target of requestedTargets.split(',')) {
    verifyPair(test, target, engine);
    console.log(`PASS ${engine.name} ${target}`);
  }
}

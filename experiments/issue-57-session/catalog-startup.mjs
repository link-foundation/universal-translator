import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const translator = process.argv[2] ?? 'target/debug/universal-translator';
const source = 'console.log(42);\n';
const cases = {
  formal: { args: ['translate', 'javascript', 'python', '-'], input: source },
  controlled: {
    args: ['translate', 'javascript', 'minimal-japanese', '-'],
    input: source,
  },
  listing: { args: ['languages', '--json'] },
};
for (const [label, { args, input }] of Object.entries(cases)) {
  const runs = [];
  for (let index = 0; index < 3; index++) {
    const start = performance.now();
    execFileSync(translator, args, {
      input,
      stdio: ['pipe', 'ignore', 'pipe'],
    });
    runs.push(Math.round(performance.now() - start));
  }
  runs.sort((left, right) => left - right);
  console.log(`${label}: ${runs[1]} ms median (${runs.join(', ')} ms)`);
}

// Issue 25: the JavaScript and the Rust engine write the same Rust for a text
// built at run time, and read it back to the same meta program.
//
// Build the Rust engine first (`cargo build`), then:
//
//   node experiments/issue-25-engine-parity.mjs [--show] [case ...]
import { spawnSync } from 'node:child_process';
import { cases } from './issue-25-owned-texts.mjs';

const engines = {
  javascript: ['node', ['bin/universal-translator.js']],
  rust: ['target/debug/universal-translator', []],
};

function run(engine, words, input) {
  const [command, leading] = engines[engine];
  const done = spawnSync(command, [...leading, ...words, '-'], {
    input,
    encoding: 'utf8',
  });
  return done.status === 0 ? done.stdout : `failed: ${done.stderr}`;
}

// The engines order the keys of a node differently, only the JavaScript
// engine prints an empty list of imports and the reading of a text, and only
// the Rust engine prints the kind of a parameter.
function canonical(value) {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  return Object.fromEntries(
    Object.keys(value)
      .filter((key) => !['imports', 'reading'].includes(key))
      .filter((key) => !(key === 'kind' && value.kind === 'Parameter'))
      .sort()
      .map((key) => [key, canonical(value[key])])
  );
}

const sameKeys = (output) =>
  output.startsWith('{')
    ? JSON.stringify(canonical(JSON.parse(output)), null, 1)
    : output;
const asWritten = (output) => output;

const steps = [
  ['write', ['translate', 'typescript', 'rust'], (source) => source, asWritten],
  ['read', ['meta', 'rust', '--json'], (_, written) => written, sameKeys],
  [
    'back',
    ['translate', 'rust', 'typescript'],
    (_, written) => written,
    asWritten,
  ],
  // The prints as calls of the common library, whose operations take a &str.
  [
    'library',
    ['translate', 'typescript', 'rust', '--common-library'],
    (source) => source,
    asWritten,
  ],
];

const flags = process.argv.slice(2).filter((word) => word.startsWith('--'));
const chosen = process.argv.slice(2).filter((word) => !word.startsWith('--'));
let failures = 0;
for (const [title, source] of Object.entries(cases)) {
  if (chosen.length && !chosen.includes(title)) {
    continue;
  }
  const written = run('javascript', steps[0][1], source);
  const problems = [];
  for (const [step, words, input, compared] of steps) {
    const outputs = Object.keys(engines).map((engine) =>
      compared(run(engine, words, input(source, written)))
    );
    if (outputs[0] !== outputs[1] || outputs[0].startsWith('failed: ')) {
      problems.push(`${step}:\n${outputs.join('\n--- rust engine ---\n')}`);
    }
  }
  failures += problems.length ? 1 : 0;
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${title}`);
  if (flags.includes('--show')) {
    console.log(written);
  }
  problems.forEach((problem) => console.log(problem));
}
process.exitCode = failures ? 1 : 0;

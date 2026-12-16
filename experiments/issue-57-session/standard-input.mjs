// Read multiple lines from one stream so a replacement reader cannot lose
// prefetched data. Cover UTF-8, embedded zero, CRLF, bare CR and repeated EOF.
import { readFileSync } from 'node:fs';
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const streamOnly = process.argv.includes('--stream-only');
const [rust, selection] = process.argv
  .slice(2)
  .filter((arg) => arg !== '--stream-only');
const targets = selection?.split(',') ?? [
  'php',
  'php@5',
  'python@2',
  'javascript@es5',
  'cpp',
  'java',
  'java@1.4',
  'csharp',
  'csharp@5',
  'dart',
  'd',
  'nim',
  'julia',
  'go',
  'kotlin',
  'swift',
  'scala',
  'scala@2.9',
  'groovy',
  'vb',
  'perl',
];
const task = {
  source: `import { readLine } from './common-library.mjs';

for (let line = 0; line < 6; line++) {
  console.log(readLine());
}
`,
  runs: [
    {
      input: '\r\n🍎 café\nab\0c\r\nd\re\r',
      stdout: '\n🍎 café\nab\0c\nd\re\r\n\n\n',
    },
  ],
};
const examples = (streamOnly ? [] : [469, 1541]).map((page) =>
  JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${page}.json`, import.meta.url)
    )
  )
);
for (const engine of [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
]) {
  for (const target of targets) {
    try {
      for (const program of [task, ...examples]) {
        verifyPair(program, target, engine);
      }
      console.log('PASS', engine.name, target);
    } catch (error) {
      console.error(engine.name, target, error.message);
      process.exitCode = 1;
    }
  }
}

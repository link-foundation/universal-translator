// Read multiple lines from one stream so a replacement reader cannot lose
// prefetched data. Cover UTF-8, embedded zero, CRLF, bare CR and repeated EOF.
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [rust, selection] = process.argv.slice(2);
const targets = selection?.split(',') ?? [
  'php',
  'php@5',
  'cpp',
  'java',
  'java@1.4',
  'csharp',
  'csharp@5',
  'dart',
  'd',
  'nim',
  'julia',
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
for (const engine of [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
]) {
  for (const target of targets) {
    try {
      verifyPair(task, target, engine);
      console.log('PASS', engine.name, target);
    } catch (error) {
      console.error(engine.name, target, error.message);
      process.exitCode = 1;
    }
  }
}

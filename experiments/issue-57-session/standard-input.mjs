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
  'bash',
  'php',
  'php@5',
  'python@2',
  'javascript@es5',
  'c',
  'objc',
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
  'fortran',
  'pascal',
  'ada',
  'r',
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
// Cross the library's initial allocation and Pascal's short-string limit.
const longLine = `${'😀'.repeat(100)}  `;
const storedLines = {
  source: `import { readLine } from './common-library.mjs';
const first = readLine();
const second = readLine();
console.log(first);
console.log(second);
`,
  runs: [{ input: `${longLine}\r\na\0b`, stdout: `${longLine}\na\0b\n` }],
};
const embeddedZero = {
  source: `import { readLine } from './common-library.mjs';
const a = readLine();
const b = readLine();
console.log(a.length);
if (a < b) {
  console.log(a);
}
`,
  runs: [
    { input: '😀\0x\n😀a\n', stdout: '4\n😀\0x\n' },
    { input: 'a\0\na\n', stdout: '2\n' },
    { input: 'a\0x\na\0y\n', stdout: '3\na\0x\n' },
  ],
};
for (const engine of [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
]) {
  for (const target of targets) {
    try {
      if (
        ['c', 'objc', 'r', 'bash', 'matlab', 'gml', 'zig', 'sql'].includes(
          target
        )
      ) {
        verifyPair(embeddedZero, target, engine);
      }
      if (
        [
          'c',
          'objc',
          'fortran',
          'pascal',
          'ada',
          'r',
          'bash',
          'matlab',
          'gml',
          'zig',
          'sql',
        ].includes(target)
      ) {
        verifyPair(storedLines, target, engine);
      }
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

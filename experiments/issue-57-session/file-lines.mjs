// Reuse both arrays after loading the second file to check buffer ownership.
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [
  rust,
  targets = 'ada,pascal,go,c,cpp,php,php@5,perl,java,java@1.4,javascript@es5',
] = process.argv.slice(2);
const source = `import { readFileLines } from './common-library.mjs';
const first = readFileLines("first.txt");
const second = readFileLines("second.txt");
console.log(first.length);
console.log(second.length);
for (const line of first) {
  console.log(line);
}
for (const item of second) {
  console.log(item);
}
`;
const runs = [
  {
    files: { 'first.txt': 'λ'.repeat(300), 'second.txt': '\r' },
    stdout: `1\n1\n${'λ'.repeat(300)}\n\r\n`,
  },
  {
    files: { 'first.txt': '', 'second.txt': '\r\n' },
    stdout: '0\n1\n\n',
  },
  {
    files: { 'first.txt': '\nα\0β\r\n\n', 'second.txt': '😀\ra\nfinal\r' },
    stdout: '3\n2\n\nα\0β\n\n😀\ra\nfinal\r\n',
  },
];
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];
for (const engine of engines) {
  for (const target of targets.split(',')) {
    try {
      verifyPair({ source, runs }, target, engine);
      console.log('PASS', engine.name, target);
    } catch (error) {
      console.error('FAIL', engine.name, target, error.stderr || error.message);
      process.exitCode = 1;
    }
  }
}

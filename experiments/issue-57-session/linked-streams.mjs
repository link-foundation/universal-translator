// Verify stream boundaries and the exact bytes created by linked runtimes.
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [
  rust,
  targets = 'csharp,csharp@5,vb,kotlin,scala,scala@2.9,groovy,swift,python@2,python@3.5,python@3.12,python@3.13',
] = process.argv.slice(2);
const source = `import { readCharacter, readLine, readFile, readFileLines, writeFile, appendFile } from './common-library.mjs';
const first = readCharacter();
const rest = readLine();
const last = readCharacter();
const eof = readCharacter();
const text = readFile("source");
const lines = readFileLines("source");
writeFile("copy", text);
appendFile("copy", first);
appendFile("new", rest);
console.log(last);
console.log(eof);
console.log(lines.length);
for (const line of lines) {
  console.log(line);
}
`;
const text = '\uFEFFα\0β\r\n\n🌊\ra\nfinal\r';
const runs = [
  {
    input: '😀one\0two\r\nλ',
    files: { source: text, copy: 'old'.repeat(20) },
    written: { copy: `${text}😀`, new: 'one\0two' },
    stdout: 'λ\n\n4\n\uFEFFα\0β\n\n🌊\ra\nfinal\r\n',
  },
  {
    input: '\0two\r',
    files: { source: '\r\n' },
    written: { copy: '\r\n\0', new: 'two\r' },
    stdout: '\n\n1\n\n',
  },
  {
    input: '',
    files: { source: '' },
    written: { copy: '', new: '' },
    stdout: '\n\n0\n',
  },
];

for (const engine of [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
]) {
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

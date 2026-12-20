// Alternate input operations. A 4096-byte prefetch ends after the leading
// byte of the emoji. The remaining bytes have to come from the same stream.
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [
  rust,
  targets = 'javascript,typescript,javascript@es5,python,python@2,go,rust,ruby,c,cpp,java,java@1.4,php,php@5,perl',
] = process.argv.slice(2);
const source = `import { readCharacter, readLine } from './common-library.mjs';
const a = readCharacter();
const b = readLine();
const c = readCharacter();
const d = readCharacter();
const e = readCharacter();
const f = readCharacter();
const g = readLine();
const h = readCharacter();
const i = readCharacter();
console.log(a);
console.log(b);
console.log(c);
console.log(d);
console.log(e);
console.log(f);
console.log(g);
console.log(h);
console.log(i);
`;
const prefix = 'x'.repeat(4094);
const runs = [
  {
    input: 'é\r\n😀\0\r\nlast\n終',
    stdout: 'é\n\n😀\n\0\n\r\n\n\nlast\n終\n\n',
  },
  {
    input: `a${prefix}\n😀e\u0301🦊next\r\n`,
    stdout: `a\n${prefix}\n😀\ne\n\u0301\n🦊\nnext\n\n\n`,
  },
  { input: '', stdout: '\n'.repeat(9) },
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

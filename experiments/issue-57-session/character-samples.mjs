// Alternate input operations. A 4096-byte prefetch ends after the leading
// byte of the emoji. The remaining bytes have to come from the same stream.
export const source = `import { readCharacter, readLine } from './common-library.mjs';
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
const prefixes = [4093, 4094].map((length) => 'x'.repeat(length));
export const runs = [
  {
    input: 'é\r\n😀\0\r\nlast\n終',
    stdout: 'é\n\n😀\n\0\n\r\n\n\nlast\n終\n\n',
  },
  ...prefixes.map((prefix) => ({
    input: `a${prefix}\n😀e\u0301🦊next\r\n`,
    stdout: `a\n${prefix}\n😀\ne\n\u0301\n🦊\nnext\n\n\n`,
  })),
  { input: '', stdout: '\n'.repeat(9) },
];

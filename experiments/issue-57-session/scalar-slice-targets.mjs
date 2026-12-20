// Exercise scalar positions across UTF-8, UTF-16 and character-based targets.
import { readFileSync } from 'node:fs';
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [
  binary,
  targets = 'scala,scala@2.9,groovy,vb,d,nim,pascal,fortran,bash,ada,zig,julia,matlab,lean,rocq,gml',
] = process.argv.slice(2);
const source =
  readFileSync(
    new URL('../../examples/programs/substring.js', import.meta.url),
    'utf8'
  ) +
  `
console.log(ut_scalar_slice(input, 3, 900));
console.log(ut_scalar_slice(input, 900, 901));
console.log(ut_scalar_slice(input, 0, -1));
console.log(ut_scalar_slice("", 0, 1));
`;
const runs = [{ stdout: '😀e\u0301\na😀\n\n\u0301z\n\n\n\n' }];
for (const engine of [
  javascriptEngine(),
  ...(binary && binary !== '-' ? [rustEngine(binary)] : []),
]) {
  for (const language of targets.split(',')) {
    verifyPair({ source, runs }, language, engine);
    console.log(`PASS\t${engine.name}\t${language}\tUnicode scalar slice`);
  }
}

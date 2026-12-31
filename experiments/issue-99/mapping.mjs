import { readFileSync } from 'node:fs';
import { translatePair } from '../../js/src/live/translate-pair.js';

for (const [name, ext, from, to] of [
  ['repeat-a-string', 'groovy', 'groovy', 'bash'],
  ['linear-search', 'pas', 'pascal', 'perl'],
  ['sum-digits-of-an-integer', 'adb', 'ada', 'nasm'],
  ['ackermann-function', 'd', 'd', 'objc'],
]) {
  const input = readFileSync(
    `examples/programs/translated/${name}/${name}.${ext}`,
    'utf8'
  );
  const pair = translatePair({ input, from, to, mode: 'context-dependent' });
  console.log(name, pair.error ?? pair.errors);
  const targets = pair.text?.split('\n') ?? [];
  for (const [i, line] of input.split('\n').entries()) {
    const links = pair.lineMap?.filter(([a]) => a === i).map(([, b]) => b + 1);
    console.log(i + 1, line, '->', links?.join(','));
  }
  targets.forEach((line, i) => console.log(i + 1, line));
}

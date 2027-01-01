import { readFileSync } from 'node:fs';
import { translatePair } from '../../js/src/live/translate-pair.js';

const root = 'examples/programs/translated/linear-search/linear-search';
for (const [ext, machine] of [
  ['il', 'cil'],
  ['j', 'jvm'],
  ['wat', 'wat'],
  ['ll', 'llvm'],
]) {
  for (const reverse of [false, true]) {
    const input = readFileSync(`${root}.${reverse ? 'pl' : ext}`, 'utf8');
    const from = reverse ? 'perl' : machine;
    const to = reverse ? machine : 'perl';
    const { text, lineMap, errors } = translatePair({
      input,
      from,
      to,
      mode: 'context-dependent',
    });
    console.log(from, to, errors?.length);
    const lines = (reverse ? text : input).split('\n');
    for (const [i, line] of lines.entries()) {
      if (
        /\.var |\.locals |local \$\w|alloca |[la]store \d|stloc |local\.set \$\w|store .*\.addr/u.test(
          line
        )
      ) {
        console.log(
          i,
          line.trim(),
          '->',
          lineMap
            .filter((pair) => pair[+reverse] === i)
            .map((pair) => pair[+!reverse])
            .join(',')
        );
      }
    }
  }
}

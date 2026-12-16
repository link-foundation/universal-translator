import { readFileSync } from 'node:fs';
import { cilReservedNames } from '../../scripts/cil-grammar.mjs';

export const cilInputs = new Map(
  ['asmparse.y', 'grammar_after.cpp', 'il_kywd.h', 'opcode.def'].map((name) => [
    name,
    readFileSync(
      new URL(`../../data/grammars/cil/${name}`, import.meta.url),
      'utf8'
    ),
  ])
);
export const reservedNames = cilReservedNames(cilInputs);
if (
  process.argv[1] &&
  import.meta.url === new URL(process.argv[1], 'file:').href
) {
  console.log(JSON.stringify(reservedNames, null, 2));
}

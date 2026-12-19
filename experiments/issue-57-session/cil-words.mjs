import { catalogInputs } from '../../scripts/grammar-cache.mjs';
import { cilReservedNames } from '../../scripts/cil-grammar.mjs';

export const cilInputs = await catalogInputs('cil', [
  'asmparse.y',
  'grammar_after.cpp',
  'il_kywd.h',
  'opcode.def',
]);
export const reservedNames = cilReservedNames(cilInputs);
if (
  process.argv[1] &&
  import.meta.url === new URL(process.argv[1], 'file:').href
) {
  console.log(JSON.stringify(reservedNames, null, 2));
}

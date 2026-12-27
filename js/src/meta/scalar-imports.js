// A closed scalar program already expresses standard input-language operations
// in Meta. SQL and Agda supply their own runtimes. Decide this before rounding
// so the SQL planner can choose native expressions for scalar arithmetic.
import data from '../../../data/runtime/scalar-imports.json' with { type: 'json' };
import { walk } from './tree.js';

export function lowerScalarImports(program, { from, to }) {
  if (
    !['agda', 'sql'].includes(to) ||
    program.kind !== 'Program' ||
    !program.imports?.length ||
    !Object.hasOwn(data.imports, from) ||
    !program.imports.every((name) => data.imports[from].includes(name))
  ) {
    return program;
  }
  let scalar = true;
  walk(program, ({ kind }) => {
    if (!data.nodes.includes(kind)) {
      scalar = false;
    }
  });
  return scalar ? { ...program, imports: [] } : program;
}

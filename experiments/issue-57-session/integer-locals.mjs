import { reservedWords } from '../../js/src/formal/names.js';

// Consult only the lexical word sets. Allocate names independently of the
// translator, before rendering declarations, expressions and output. A prefix
// can already be in use, including by a local introduced later in the input.
export function fixtureLocals(program, id) {
  const reserved = reservedWords[id.split('@')[0]];
  if (!reserved) {
    return program;
  }
  const occupied = new Set(program.names);
  const replacements = new Map();
  for (const original of program.names) {
    if (reserved.has(original)) {
      let next = original;
      do {
        next = `ut${next}`;
      } while (reserved.has(next) || occupied.has(next));
      replacements.set(original, next);
      occupied.add(next);
    }
  }
  if (!replacements.size) {
    return program;
  }
  const local = (value) => replacements.get(value) ?? value;
  return {
    names: program.names.map(local),
    statements: program.statements.map((item) => ({
      ...item,
      name: local(item.name),
      left: local(item.left),
      right: local(item.right),
      output: local(item.output),
    })),
  };
}

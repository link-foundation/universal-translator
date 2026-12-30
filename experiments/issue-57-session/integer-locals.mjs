import { reservedWords } from '../../js/src/formal/names.js';

// Consult only the lexical word sets. Allocate names independently of the
// translator, before rendering declarations, expressions and output. A prefix
// can already be in use, including by a local introduced later in the input.
export function fixtureLocals(program, id) {
  const [language] = id.split('@');
  const reserved = reservedWords[language];
  if (!reserved) {
    return program;
  }
  // Scalar fixtures never call the Fortran SIZE or RANK intrinsics, so locals
  // can shadow them. Keep the production writer's safeguards separate.
  // Pascal and Fortran both reserve the fixture's program name Search.
  const needsPrefix = (name) =>
    (['fortran', 'pascal'].includes(language) &&
      name.toLowerCase() === 'search') ||
    (language === 'kova' && name === 'main') ||
    (reserved.has(name) &&
      !(language === 'fortran' && ['size', 'rank'].includes(name)));
  const occupied = new Set(program.names);
  const replacements = new Map();
  for (const original of program.names) {
    if (needsPrefix(original)) {
      let next = original;
      do {
        next = `ut${next}`;
      } while (needsPrefix(next) || occupied.has(next));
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

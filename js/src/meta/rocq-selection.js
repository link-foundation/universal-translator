// The caller provides ordered rows with nullable fields. Defer traversal of
// LINQ inputs by returning a function, forcing only when given tt.
const prefix =
  'From Stdlib Require Import List String.\nOpen Scope string_scope.\n';
const identifier = /^[a-z][A-Za-z_0-9]*$/u;

export function rocqProjection({ input, row, key }, eager) {
  if (
    !identifier.test(input) ||
    !identifier.test(row) ||
    !/^[A-Za-z_][A-Za-z_0-9 ]*$/u.test(key)
  ) {
    return;
  }
  const table = `(table_${input} : list (string -> option A))`;
  const lookup = `(fun record_${row} => record_${row} "${key}")`;
  const projection = `List.map ${lookup} table_${input}`;
  const force = eager ? '' : ' (_ : unit)';
  return `${prefix}Definition select {A : Type} ${table}${force} : list (option A) :=\n  ${projection}.\n`;
}

export function readRocqProjection(source) {
  if (!source.startsWith(prefix)) {
    return;
  }
  const match =
    /List\.map \(fun record_([a-zA-Z_0-9]+) => record_[a-zA-Z_0-9]+ "([A-Za-z_][A-Za-z_0-9 ]*)"\) table_([a-zA-Z_0-9]+)\.\n$/u.exec(
      source
    );
  if (match) {
    const [, row, key, input] = match;
    const eager = !source.includes('(_ : unit)');
    const slots = { input, row, key };
    if (rocqProjection(slots, eager) === source) {
      return { ...slots, eager };
    }
  }
}

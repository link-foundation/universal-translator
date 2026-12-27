// Rows keep their keys even when a field is null. The element type can be
// Option[T] in Nim or Nullable!T in D, with no sentinel for exhaustion.
export const rangeTargets = new Set(['nim', 'd']);

function nimSelection(table, record, lookup, eager) {
  const signature = eager ? 'proc' : 'iterator';
  const result = eager ? 'seq[T]' : 'T';
  const project = eager ? `result.add(${lookup})` : `yield ${lookup}`;
  return [
    'import std/tables',
    '',
    `${signature} select*[T](${table}: seq[TableRef[string, T]]): ${result} =`,
    `  for ${record} in ${table}:`,
    `    ${project}`,
    '',
  ].join('\n');
}

function dSelection(table, record, lookup, eager) {
  return [
    'import std.algorithm.iteration : map;',
    ...(eager ? ['import std.array : array;'] : []),
    '',
    `auto select(T)(T[string][] ${table}) {`,
    `    auto view = ${table}.map!(${record} => ${lookup});`,
    eager ? '    return view.array;' : '    return view;',
    '}',
    '',
  ].join('\n');
}

export function rangeProjection({ input, row, key }, eager, id) {
  if (
    !rangeTargets.has(id) ||
    ![input, row].every((x) => /^[a-z][A-Za-z_0-9]*$/u.test(x)) ||
    !/^[A-Za-z_][A-Za-z_0-9 ]*$/u.test(key) ||
    (id === 'nim' &&
      [input, row].some((x) => x.endsWith('_') || x.includes('__')))
  ) {
    return;
  }
  const table = `table_${input}`;
  const record = `record_${row}`;
  const lookup = `${record}["${key}"]`;
  const render = id === 'nim' ? nimSelection : dSelection;
  return render(table, record, lookup, eager);
}

export function readRangeProjection(source, id) {
  if (
    !source.startsWith(
      id === 'nim'
        ? 'import std/tables\n'
        : 'import std.algorithm.iteration : map;\n'
    )
  ) {
    return;
  }
  const input = /table_([a-z][a-zA-Z_0-9]*)/u.exec(source)?.[1];
  const lookup =
    /record_([a-z][a-zA-Z_0-9]*)\["([A-Za-z_][a-zA-Z_0-9 ]*)"\]/u.exec(source);
  if (!input || !lookup) {
    return;
  }
  const eager = source.includes(
    id === 'nim' ? 'result.add(' : 'return view.array;'
  );
  const slots = { input, row: lookup[1], key: lookup[2] };
  if (rangeProjection(slots, eager, id) === source) {
    return { ...slots, eager };
  }
}

import syntax from '../../../data/runtime/assembly-selections.json' with { type: 'json' };

// System V AMD64, AAPCS64 and LLVM use the same 64-bit C interface.
// project_table(rows, count, lookup, output[, index]) returns cells written.
export function assemblyProjection({ input, row, key }, eager, id) {
  if (
    ![input, row].every((x) => /^[a-zA-Z][a-zA-Z_0-9]*$/u.test(x)) ||
    !/^[a-zA-Z_][a-zA-Z_0-9 ]*$/u.test(key)
  ) {
    return;
  }
  const profile = syntax[id];
  return [
    'header',
    eager ? 'loop' : 'index',
    'lookup',
    eager ? 'append' : 'yield',
    'footer',
  ]
    .flatMap((part) => profile[part])
    .join('\n')
    .replaceAll('@input', input)
    .replaceAll('@row', row)
    .replaceAll('@key', key)
    .replaceAll('@length', String(key.length + 1));
}

export function readAssemblyProjection(source, id) {
  const input = /project_([a-zA-Z][a-zA-Z_0-9]*)[:(]/u.exec(source)?.[1];
  const row = /^(?:\.L?)?row_([a-zA-Z][a-zA-Z_0-9]*):/mu.exec(source)?.[1];
  const key = /"([a-zA-Z_][a-zA-Z_0-9 ]*)(?:\\00)?"/u.exec(source)?.[1];
  if (!input || !row || !key) {
    return;
  }
  const eager = source.includes(
    syntax[id].append.map((line) => line.replace('@row', row)).join('\n')
  );
  if (assemblyProjection({ input, row, key }, eager, id) === source) {
    return { input, row, key, eager };
  }
}

import syntax from '../../../data/runtime/vb-pascal-selections.json' with { type: 'json' };

// Both targets accept nullable cells and preserve the input's iteration order.
export function vbPascalSelection({ input, row, key }, eager, id) {
  if (
    ![input, row].every((x) => /^[a-zA-Z][a-zA-Z_0-9]*$/u.test(x)) ||
    !/^[A-Za-z_][A-Za-z_0-9 ]*$/u.test(key)
  ) {
    return;
  }
  const lines =
    id === 'vb'
      ? syntax.vb
      : [...syntax.pascal, ...syntax[eager ? 'eager' : 'deferred']];
  return lines
    .join('\n')
    .replaceAll('@input', input)
    .replaceAll('@row', row)
    .replaceAll('@key', key)
    .replace('@materialize', eager ? '.ToArray()' : '');
}

export function readVbPascalSelection(source, id) {
  const input = /Project\(table_([a-zA-Z][a-zA-Z_0-9]*)/u.exec(source)?.[1];
  const lookup =
    id === 'vb'
      ? /record_([a-zA-Z][a-zA-Z_0-9]*)\("([A-Za-z_][A-Za-z_0-9 ]*)"\)/u.exec(
          source
        )
      : /record_([a-zA-Z][a-zA-Z_0-9]*)\.Lookup\('([A-Za-z_][A-Za-z_0-9 ]*)'\)/u.exec(
          source
        );
  if (!input || !lookup) {
    return;
  }
  const slots = { input, row: lookup[1], key: lookup[2] };
  const eager = source.includes(
    id === 'vb' ? '.ToArray()' : 'SetLength(Result,'
  );
  if (vbPascalSelection(slots, eager, id) === source) {
    return { ...slots, eager };
  }
}

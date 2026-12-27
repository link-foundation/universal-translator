import syntax from '../../../data/runtime/ada-zig-selections.json' with { type: 'json' };

// Ada identifiers cannot end in an underscore or contain adjacent ones.
const spelling = (value, id) =>
  id === 'ada' ? value.replaceAll('_', '_u') : value;
const original = (value, id) =>
  id === 'ada' ? value.replaceAll('_u', '_') : value;

export function adaZigSelection({ input, row, key }, eager, id) {
  if (
    ![input, row].every((x) => /^[a-zA-Z][a-zA-Z_0-9]*$/u.test(x)) ||
    !/^[A-Za-z_][A-Za-z_0-9 ]*$/u.test(key)
  ) {
    return;
  }
  const profile = syntax[id];
  return [
    ...profile.header,
    ...profile[eager ? 'eager' : 'deferred'],
    ...profile.footer,
  ]
    .join('\n')
    .replaceAll('@input', spelling(input, id))
    .replaceAll('@row', spelling(row, id))
    .replaceAll('@key', key);
}

export function readAdaZigSelection(source, id) {
  const input = /(?:Table|table)_([a-zA-Z][a-zA-Z_0-9]*):? /u.exec(source)?.[1];
  const lookup =
    id === 'ada'
      ? /Lookup \(Record_([a-zA-Z][a-zA-Z_0-9]*), "([A-Za-z_][A-Za-z_0-9 ]*)"\)/u.exec(
          source
        )
      : /record_([a-zA-Z][a-zA-Z_0-9]*)\.lookup\("([A-Za-z_][A-Za-z_0-9 ]*)"\)/u.exec(
          source
        );
  if (!input || !lookup) {
    return;
  }
  const slots = {
    input: original(input, id),
    row: original(lookup[1], id),
    key: lookup[2],
  };
  const eager = source.includes(
    id === 'ada' ? '[for Index in ' : 'output: []?Value'
  );
  if (adaZigSelection(slots, eager, id) === source) {
    return { ...slots, eager };
  }
}

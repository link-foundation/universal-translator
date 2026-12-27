// A sparse associative table uses "index:field" keys. Its explicit row count
// includes all-null rows. Bash's presence expansion distinguishes null from "".
function bashSelection(table, record, key, eager) {
  const cell = `${table}[\${${record}}:${key}]`;
  const read = (suffix) => [
    `    ut_present${suffix}="\${${cell}+1}"`,
    `    ut_value${suffix}="\${${cell}-}"`,
  ];
  const start = [
    'ut_select() {',
    '  [[ ${1-} =~ ^(0|[1-9][0-9]{0,17})$ ]] || return 2',
    '  ut_count=$1',
  ];
  if (eager) {
    return [
      ...start,
      '  ut_present=()',
      '  ut_value=()',
      `  local ${record}`,
      `  for ((${record}=0; ${record}<ut_count; ${record}++)); do`,
      ...read(`[${record}]`),
      '  done',
      '}',
      '',
    ].join('\n');
  }
  return [
    ...start,
    '  ut_cursor=0',
    '}',
    'ut_next() {',
    '  ((ut_cursor < ut_count)) || return 1',
    `  local ${record}=$ut_cursor`,
    ...read('').map((line) => line.slice(2)),
    '  ut_cursor=$((ut_cursor+1))',
    '}',
    '',
  ].join('\n');
}

// An ordered cell vector contains containers.Map records. Empty values remain
// cells in the snapshot, and the lazy view reports its length separately.
function matlabSelection(table, record, key, eager) {
  return [
    `function [values, count] = ut_select(${table})`,
    `  count = numel(${table});`,
    `  project = @(${record}) ${record}('${key}');`,
    eager
      ? `  values = cellfun(project, ${table}, 'UniformOutput', false);`
      : `  values = @(index) project(${table}{index});`,
    'end',
    '',
  ].join('\n');
}

export function indexedProjection({ input, row, key }, eager, id) {
  if (
    !['bash', 'matlab'].includes(id) ||
    ![input, row].every((x) => /^[a-z][a-zA-Z_0-9]*$/u.test(x)) ||
    !/^[A-Za-z_][a-zA-Z_0-9 ]*$/u.test(key) ||
    (id === 'matlab' && (input.length > 57 || row.length > 56))
  ) {
    return;
  }
  const render = id === 'bash' ? bashSelection : matlabSelection;
  return render(`table_${input}`, `record_${row}`, key, eager);
}

export function readIndexedProjection(source, id) {
  const bash = id === 'bash';
  if (
    !source.startsWith(
      bash ? 'ut_select() {\n' : 'function [values, count] = ut_select('
    )
  ) {
    return;
  }
  const input = /\btable_([a-z][a-zA-Z_0-9]*)/u.exec(source)?.[1];
  const lookup = (
    bash
      ? /\$\{record_([a-z][a-zA-Z_0-9]*)\}:([A-Za-z_][a-zA-Z_0-9 ]*)\]/u
      : /record_([a-z][a-zA-Z_0-9]*)\('([A-Za-z_][a-zA-Z_0-9 ]*)'\)/u
  ).exec(source);
  if (!input || !lookup) {
    return;
  }
  const slots = { input, row: lookup[1], key: lookup[2] };
  const eager = source.includes(bash ? 'ut_present=()' : 'cellfun(');
  if (indexedProjection(slots, eager, id) === source) {
    return { ...slots, eager };
  }
}

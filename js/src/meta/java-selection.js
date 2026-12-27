// A list view reads one nullable cell whenever its corresponding element is
// requested. Copying the view snapshots the SQL result at selection time.
const prefix = 'import java.util.*;\n\nfinal class Selection {\n';
export const javaTargets = new Set(['java', 'java@5', 'java@1.4']);

export function javaProjection({ input, row, key }, eager, legacy) {
  if (
    ![input, row].every((id) => /^[a-z][A-Za-z_0-9]*$/u.test(id)) ||
    !/^[A-Za-z_][A-Za-z_0-9 ]*$/u.test(key)
  ) {
    return;
  }
  const table = `table_${input}`;
  const record = `record_${row}`;
  const element = legacy ? '' : '<Object>';
  const map = legacy ? 'Map' : 'Map<String, ?>';
  const rows = legacy ? 'List' : `List<? extends ${map}>`;
  const lookup = `${legacy ? '(Map) ' : ''}${table}.get(index)`;
  const result = eager ? `new ArrayList${element}(view)` : 'view';
  return [
    `${prefix}    static List${element} select(final ${rows} ${table}) {`,
    `        List${element} view = new AbstractList${element}() {`,
    `            public int size() { return ${table}.size(); }`,
    '            public Object get(int index) {',
    `                ${map} ${record} = ${lookup};`,
    `                return ${record}.get("${key}");`,
    '            }',
    '        };',
    `        return ${result};`,
    '    }',
    '}',
    '',
  ].join('\n');
}

export function readJavaProjection(source, version) {
  if (!source.startsWith(prefix)) {
    return;
  }
  const input = / table_([a-z][a-zA-Z_0-9]*)\) \{/u.exec(source)?.[1];
  const lookup =
    /return record_([a-z][a-zA-Z_0-9]*)\.get\("([A-Za-z_][A-Za-z_0-9 ]*)"\);/u.exec(
      source
    );
  if (!input || !lookup) {
    return;
  }
  const slots = { input, row: lookup[1], key: lookup[2] };
  const eager = source.includes('return new ArrayList');
  if (javaProjection(slots, eager, version === '1.4') === source) {
    return { ...slots, eager };
  }
}

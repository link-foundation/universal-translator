// SQLite scripts from the controlled recipe tree. Each recursive row performs
// one test, write or output. Calls are specialized at their binding sites.
import { symbols } from './recipe-operations.mjs';
import { recipeTree } from './recipe-range.mjs';

const operators = {
  ...symbols,
  equal: '=',
  'not-equal': '<>',
  and: 'AND',
  or: 'OR',
  'integer-divide': '/',
};
function unsupported(kind) {
  throw new Error(`Unsupported SQL recipe: ${kind}`);
}
function quote(value) {
  if (value.includes('\0')) {
    unsupported('NUL');
  }
  return `'${value.replaceAll("'", "''")}'`;
}
function numeric(value) {
  if (!/^-?\d+(?:\.\d+)?$/u.test(value)) {
    unsupported('number');
  }
  return value;
}

function modifiesTable(items, key) {
  return items.some(
    (row) =>
      row.kind === 'set-element' ||
      row.name?.[1] === key ||
      modifiesTable(row.body, key)
  );
}

class Flow {
  constructor(functions) {
    this.functions = functions;
  }
  steps = [];
  textTables = [];
  textBinding(value) {
    const name = `v_word${this.textTables.length}`;
    this.textTables.push({ name, value });
    return `(SELECT value FROM ${name})`;
  }
  columns = [];
  active = new Set();
  emit(fields) {
    if (this.steps.length >= 128) {
      unsupported('transition count');
    }
    const row = { next: this.steps.length + 1, ...fields };
    this.steps.push(row);
    return row;
  }
  bind(value) {
    if (this.columns.length >= 32) {
      unsupported('column count');
    }
    const key = `v_cell${this.columns.length}`;
    this.columns.push(key);
    this.emit({ key, value });
    return key;
  }
  expression([kind, a], scope) {
    const sub = (term) => this.expression(term, scope);
    // Effectful boolean operands must short-circuit before evaluating a call.
    if ((kind === 'and' || kind === 'or') && a.left[0] === 'call') {
      const key = this.bind(sub(a.left));
      const branch = this.emit({
        test: `(${key} = ${kind === 'and' ? 1 : 0})`,
      });
      this.emit({ key, value: sub(a.right) });
      branch.next = this.steps.length;
      return key;
    }
    if (['call', 'call-without-arguments', 'invoke'].includes(kind)) {
      return this.invoke(a, sub);
    }
    if (kind === 'join') {
      return this.join(a, sub);
    }
    if (['array', 'element', 'length', 'new-array'].includes(kind)) {
      return this.vector(kind, a, sub);
    }
    if (kind === 'add' && a.right[0] === 'text') {
      unsupported('text addition');
    }
    if (Object.hasOwn(operators, kind) && kind !== 'divide') {
      return `(${sub(a.left)} ${operators[kind]} ${sub(a.right)})`;
    }
    return this.atom(kind, a, sub, scope);
  }

  block(items, scope, exits) {
    const term = (v) => this.expression(v, scope);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const { kind, value } = item;
      if (['declare', 'assign', 'set-element'].includes(kind)) {
        this.write(item, scope, term);
      } else if (kind === 'return-value') {
        if (i !== items.length - 1) {
          unsupported('early return');
        }
        return term(value);
      } else if (kind === 'print-line') {
        this.output(value, term);
      } else if (kind === 'evaluate') {
        if (term(item.expression) !== undefined) {
          unsupported('ignored value');
        }
      } else if (kind === 'break-loop' && exits) {
        exits.push(this.emit({}));
      } else if (['if', 'while', 'for'].includes(kind)) {
        const result = this.control(items, i, scope, exits, term);
        if (result !== undefined) {
          return result;
        }
        if (items[i + 1]?.kind === 'else') {
          i++;
        }
      } else {
        unsupported(kind);
      }
    }
  }
  query(body) {
    const first = body[0]?.value;
    const input = first?.[1]?.arguments?.[1];
    // Consecutive calls over a numeric interval can share a loop and
    // immutable lookup table, without expanding the function per input.
    if (
      body.length > 32 &&
      first?.[0] === 'call' &&
      input.length === 1 &&
      body.every(
        ({ kind, value }, i) =>
          kind === 'print-line' &&
          value[0] === 'call' &&
          value[1].callee[1] === first[1].callee[1] &&
          value[1].arguments[1].length === 1 &&
          value[1].arguments[1][0][0] === 'number' &&
          Number(value[1].arguments[1][0][1]) === Number(input[0][1]) + i
      )
    ) {
      const fn = this.functions.get(first[1].callee[1]);
      const scope = new Map();
      const [table, ...rest] = fn.body;
      if (
        table.kind !== 'declare' ||
        table.value[0] !== 'array' ||
        modifiesTable(rest, table.name[1])
      ) {
        unsupported('shared table');
      }
      this.block([table], scope);
      const key = this.bind(numeric(input[0][1]));
      scope.set(fn.parameters[1][0][1], key);
      const start = this.steps.length;
      const branch = this.emit({
        test: `(${key} < ${Number(input[0][1]) + body.length})`,
      });
      this.emit({ output: this.block(rest, scope) });
      this.emit({ key, value: `(${key} + 1)`, next: start });
      branch.next = this.steps.length;
    } else {
      this.block(body, new Map());
    }
    return render(this.steps, this.columns, this.textTables);
  }

  invoke(a, sub) {
    const fn = a.target ? sub(a.target) : this.functions.get(a.callee[1]);
    if (!fn || this.active.has(fn)) {
      unsupported('call');
    }
    const args = (a.arguments?.[1] ?? []).map(sub);
    const local = new Map();
    const params = fn.parameters?.[1] ?? [];
    if (args.length !== params.length) {
      unsupported('argument count');
    }
    for (const [i, param] of params.entries()) {
      const arg = args[i];
      local.set(
        param[1],
        arg.startsWith?.("'")
          ? this.textBinding(arg)
          : typeof arg === 'object' || arg.startsWith('v_')
            ? arg
            : this.bind(arg)
      );
    }
    this.active.add(fn);
    const result = this.block(fn.body, local);
    this.active.delete(fn);
    return result;
  }

  vector(kind, a, sub) {
    if (kind === 'array') {
      const values = a.elements[1].map(sub);
      if (values.length > 64) {
        unsupported('large array');
      }
      if (values.every((v) => /^-?\d+$/u.test(v))) {
        return `json_array(${values.join(', ')})`;
      }
      if (values.some((v) => v.startsWith("'"))) {
        unsupported('text array');
      }
      const key = this.bind(`json_array(${values.map(() => '0').join(', ')})`);
      for (const [i, v] of values.entries()) {
        this.emit({
          key,
          value: `json_set(${key}, printf('$[%d]', ${i}), ${v})`,
        });
      }
      return { array: key };
    }
    if (kind === 'length') {
      return `json_array_length(${sub(a.array)})`;
    }
    if (kind === 'element') {
      return `json_extract(${sub(a.array)}, printf('$[%d]', ${sub(a.index)}))`;
    }
    if (kind === 'new-array') {
      const fill = sub(a.fill);
      return `printf('[%s%d]', replace(hex(zeroblob(${sub(a.length)} - 1)), '00', printf('%d,', ${fill})), ${fill})`;
    }
  }

  join(a, sub) {
    const parts = [];
    function flatten(term) {
      if (term[0] === 'join') {
        flatten(term[1].left);
        flatten(term[1].right);
      } else {
        parts.push(sub(term));
      }
    }
    flatten(['join', a]);
    if (parts.every((v) => v.startsWith("'") || v.startsWith('(SELECT'))) {
      return parts.join(' || ');
    }
    return `printf('${'%s'.repeat(parts.length)}', ${parts.join(', ')})`;
  }

  atom(kind, a, sub, scope) {
    if (kind === 'name' || kind === 'literal-name') {
      return scope.get(a) ?? unsupported('binding');
    }
    if (kind === 'number') {
      return numeric(a);
    }

    if (kind === 'bool') {
      return a ? '1' : '0';
    }
    if (kind === 'not') {
      return `(1 - ${sub(a.operand)})`;
    }
    if (kind === 'text') {
      return quote(a);
    }
    if (kind === 'negate') {
      return `(-${sub(a.operand)})`;
    }
    if (kind === 'function-reference') {
      return this.functions.get(a.name[1]) ?? unsupported('callback');
    }
    return unsupported(kind);
  }

  write(item, scope, term) {
    const { kind, name, value } = item;
    if (kind === 'declare') {
      const initial = term(value);
      scope.set(
        name[1],
        initial.array ??
          (initial.startsWith("'")
            ? name[0] === 'literal-name'
              ? this.textBinding(initial)
              : initial
            : this.bind(initial))
      );
    } else if (kind === 'assign') {
      const key = term(name);
      if (!key.startsWith('v_')) {
        unsupported('text assignment');
      }
      this.emit({ key, value: term(value) });
    } else if (kind === 'set-element') {
      const key = term(name);
      this.emit({
        key,
        value: `json_set(${key}, printf('$[%d]', ${term(item.index)}), ${term(value)})`,
      });
    }
  }

  guard(item, scope, exits, term) {
    const { kind, variable } = item;
    const local = new Map(scope);
    const loop = kind !== 'if';
    const breaks = loop ? [] : exits;
    let counter, test;
    if (kind === 'for') {
      if (item.last?.[0] !== 'subtract' || term(item.last[1].right) !== '1') {
        unsupported('range');
      }
      counter = this.bind(term(item.start));
      local.set(variable[1], counter);
      test = `(${counter} < ${term(item.last[1].left)})`;
    } else {
      const before = this.steps.length;
      test = term(item.condition);
      if (['name', 'not'].includes(item.condition[0])) {
        test = `(${test} <> 0)`;
      }
      if (loop && this.steps.length !== before) {
        unsupported('while call');
      }
    }
    return { local, loop, breaks, counter, test };
  }

  control(items, i, scope, exits, term) {
    const item = items[i];
    const { kind } = item;
    const { local, loop, breaks, counter, test } = this.guard(
      item,
      scope,
      exits,
      term
    );
    const start = this.steps.length;
    const alternative = items[i + 1]?.kind === 'else';
    const returns =
      kind === 'if' && item.body.some((s) => s.kind === 'return-value');
    const result = returns ? this.bind('0') : undefined;
    const branch = this.emit({ test });
    const yes = this.block(item.body, local, breaks);
    if (loop) {
      if (yes !== undefined) {
        unsupported('loop return');
      }
      this.emit(
        counter
          ? { next: start, key: counter, value: `(${counter} + 1)` }
          : { next: start }
      );
      for (const exit of breaks) {
        exit.next = this.steps.length;
      }
    } else if (alternative || returns) {
      const tail = alternative ? items[i + 1].body : items.slice(i + 1);
      const trailing = alternative && i + 2 !== items.length;
      return this.alternative({
        result,
        yes,
        branch,
        tail,
        scope,
        breaks,
        trailing,
      });
    } else if (yes !== undefined) {
      unsupported('early return');
    }
    branch.next = this.steps.length;
  }
  // When a branch returns early, the remainder of the function forms
  // its false arm. Both arms must initialize the same result column.
  alternative({ result, yes, branch, tail, scope, breaks, trailing }) {
    if (result) {
      this.emit({ key: result, value: yes });
    }
    const jump = this.emit({});
    branch.next = this.steps.length;

    const no = this.block(tail, new Map(scope), breaks);
    if (result) {
      if (no === undefined || trailing) {
        unsupported('conditional return');
      }
      this.emit({ key: result, value: no });
      jump.next = this.steps.length;
      return result;
    }
    if (yes !== undefined || no !== undefined) {
      unsupported('early return');
    }
    jump.next = this.steps.length;
    return;
  }
  output(value, term) {
    if (value[0] === 'number' && value[1].includes('.')) {
      const scaled = Number(numeric(value[1])) * 16;
      if (!Number.isSafeInteger(scaled)) {
        unsupported('fixed point');
      }
      const key = this.bind(String(scaled));
      this.emit({ output: `printf('%.14g', (${key} / 16.0))` });
    } else {
      this.emit({ output: term(value) });
    }
  }
}
function render(steps, columns, textTables) {
  if (!steps.some((row) => row.output)) {
    unsupported('no output');
  }
  if (textTables.length) {
    if (!steps.every((row) => row.output?.includes(' || '))) {
      unsupported('text projection');
    }
    return [
      'SAVEPOINT ut_script;',
      ...textTables.map(
        ({ name, value }) =>
          `CREATE TEMP TABLE ${name} AS SELECT ${value} AS value;`
      ),
      ...steps.map((row) => `SELECT ${row.output};`),
      ...textTables.map(({ name }) => `DROP TABLE ${name};`),
      'RELEASE ut_script;',
    ].join('\n');
  }
  if (!columns.length && steps.some((row) => row.output?.includes(' || '))) {
    unsupported('literal concatenation');
  }
  if (!columns.length && steps.every((row) => row.output)) {
    return steps.map((row) => `SELECT ${row.output};`).join('\n');
  }
  const lines = [
    `WITH RECURSIVE ut_run(${['ut_tick', 'ut_pc', 'ut_row', ...columns].join(', ')}) AS (`,
    `  VALUES (0, 0, NULL${', 0'.repeat(columns.length)})`,
  ];
  for (const [i, row] of steps.entries()) {
    const next = row.test
      ? `CASE WHEN ${row.test} THEN ${i + 1} ELSE ${row.next} END`
      : row.next;
    const state = columns.map((key) => (key === row.key ? row.value : key));
    lines.push(
      '  UNION ALL',
      `  SELECT ut_tick + 1, ${[next, row.output ?? 'NULL', ...state].join(', ')}`,
      `  FROM ut_run WHERE ut_pc = ${i}`
    );
  }
  return [
    ...lines,
    ')',
    'SELECT ut_row FROM ut_run WHERE ut_row IS NOT NULL ORDER BY ut_tick;',
  ].join('\n');
}

export function sqlSource(rows) {
  const functions = new Map();
  const main = [];
  for (const item of recipeTree(rows)) {
    if (['function', 'function-without-parameters'].includes(item.kind)) {
      functions.set(item.name[1], item);
    } else {
      main.push(item);
    }
  }

  return (
    fileCopy(main) ??
    argumentsQuery(main) ??
    `${new Flow(functions).query(main)}\n`
  );
}

function fileCopy(main) {
  const [read, write] = main;
  if (
    main.length === 2 &&
    read.kind === 'declare' &&
    write.kind === 'evaluate' &&
    write.expression[1].contents?.[1] === read.name[1] &&
    read.value[1].path?.[0] === 'text' &&
    write.expression[1].path?.[0] === 'text'
  ) {
    const src = quote(read.value[1].path[1]);
    const dest = quote(write.expression[1].path[1]);
    if (
      read.value[0] === 'read-file-bytes' &&
      write.expression[0] === 'write-file-bytes'
    ) {
      return `CREATE TEMP TABLE ut_io(status INTEGER NOT NULL);
CREATE TEMP TABLE v_data(value BLOB NOT NULL);
INSERT INTO v_data VALUES(readfile(${src}));
INSERT INTO ut_io VALUES(writefile(${dest}, (SELECT value FROM v_data)));
`;
    }
    if (read.value[0] === 'read-file' && write.expression[0] === 'write-file') {
      return `SAVEPOINT ut_script;
CREATE TEMP TABLE file_data(value TEXT NOT NULL, status INTEGER NOT NULL DEFAULT 0); INSERT INTO file_data (value) VALUES (CAST(readfile(${src}) AS TEXT)); UPDATE file_data SET status = writefile(${dest}, value);
DROP TABLE file_data;
RELEASE ut_script;
`;
    }
  }
}
function argumentsQuery(main) {
  const [read, write] = main;
  if (
    main.length === 2 &&
    read.value?.[0] === 'process-arguments' &&
    read.value[1].includeProgram[1] === false &&
    write.kind === 'for' &&
    write.start[1] === '0' &&
    write.last[0] === 'subtract' &&
    write.last[1].right[1] === '1' &&
    write.last[1].left[0] === 'length' &&
    write.last[1].left[1].array[1] === read.name[1]
  ) {
    return printArguments(read, write);
  }
}
function printArguments(read, write) {
  const [item, output] = write.body;
  if (
    write.body.length === 2 &&
    item.kind === 'declare' &&
    item.value[0] === 'element' &&
    item.value[1].array[1] === read.name[1] &&
    item.value[1].index[1] === write.variable[1] &&
    output.kind === 'print-line' &&
    output.value[1] === item.name[1]
  ) {
    return "SELECT value FROM json_each(coalesce(:ut_arguments, '[]')) ORDER BY key;\n";
  }
}

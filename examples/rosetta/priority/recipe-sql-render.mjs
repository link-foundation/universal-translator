import { releasePayload } from './recipe-sql-lifetimes.mjs';
import { lineScript } from './recipe-sql-lines.mjs';
// Render validated recipe operands, recursive state transitions and
// SQLite shell scripts that do not require a recursive query.
export function unsupported(kind) {
  throw new Error(`Unsupported SQL recipe: ${kind}`);
}
export function scalarTerm(value) {
  if (typeof value !== 'string') {
    unsupported('non-scalar operand');
  }
  return value;
}
export function quote(value) {
  if (value.includes('\0')) {
    unsupported('NUL');
  }
  return `'${value.replaceAll("'", "''")}'`;
}
export function numeric(value) {
  if (!/^-?\d+(?:\.\d+)?$/u.test(value)) {
    unsupported('number');
  }
  return value;
}

export function filledArray(length, fill) {
  // printf always emits a final element, even when zeroblob is empty.
  if (length === '0' || length === 0) {
    return 'json_array()';
  }
  return `printf('[%s%d]', replace(hex(zeroblob(${length} - 1)), '00', printf('%d,', ${fill})), ${fill})`;
}

// A packed call that builds one line per input can return fragments to
// the final aggregate. Prove that each iteration visits initialization
// and output exactly once and that no statement reads a partial line.
function lineAccumulator(steps, columns) {
  const end = steps.length - 2;
  const key = steps[end]?.output;
  if (
    !columns.includes(key) ||
    columns.length >= 64 ||
    steps.length * (columns.length + 1) > 4096
  ) {
    return;
  }
  const loop = steps.at(-1).next;
  const start = steps.findIndex((row) => row.key === key);
  if (
    !steps[loop]?.test ||
    steps[loop].next !== steps.length ||
    start <= loop ||
    steps[start].value !== "''"
  ) {
    return;
  }
  return steps.every((row, index) =>
    lineStep(row, index, { key, start, end, loop })
  )
    ? key
    : undefined;
}

function lineStep(row, index, { key, start, end, loop }) {
  const prefix = `printf('%s%s', ${key}, `;
  const mentions = (expr) => expr?.match(/v_cell\d+/gu)?.includes(key);
  if (mentions(row.test)) {
    return false;
  }
  if (index === loop) {
    return true;
  }
  if (index === end || index === start) {
    return row.next === index + 1;
  }
  if (row.output) {
    return false;
  }
  if (row.key === key) {
    return (
      row.next === index + 1 &&
      row.value.startsWith(prefix) &&
      !mentions(row.value.slice(prefix.length))
    );
  }
  if (mentions(row.value) || /^(?:'|printf\('%s)/u.test(row.value)) {
    return false;
  }
  return visitsLine(row.next, index, loop, start, end);
}

function visitsLine(next, index, loop, start, end) {
  if (index < loop || index > end) {
    return next <= loop;
  }
  return index < start
    ? next > loop && next <= start
    : next > start && next <= end;
}

export function render(steps, columns, textTables) {
  // Match the shared integer-flow budget in both SQLite readers.
  if (steps.length * columns.length > 4096) {
    if (process.env.UT_SQL_TRACE) {
      console.error(
        'SQL recipe exceeds flow budget',
        steps.length,
        columns.length
      );
    }
    unsupported('column count');
  }
  for (const row of steps) {
    for (const field of ['key', 'test', 'value', 'output']) {
      if (field in row) {
        scalarTerm(row[field]);
      }
    }
  }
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
  const accumulator = lineAccumulator(steps, columns);
  return recursiveQuery(
    accumulator ? steps : releasePayload(steps, columns),
    columns,
    accumulator
  );
}

function recursiveQuery(steps, columns, accumulator) {
  const fields = accumulator ? ['ut_line', ...columns] : columns;
  const lines = [
    `WITH RECURSIVE ut_run(${['ut_tick', 'ut_pc', 'ut_row', ...fields].join(', ')}) AS (`,
    `  VALUES (0, 0, NULL${', 0'.repeat(fields.length)})`,
  ];
  for (const [i, row] of steps.entries()) {
    const next = row.test
      ? `CASE WHEN ${row.test} THEN ${i + 1} ELSE ${row.next} END`
      : row.next;
    const append = accumulator && row.key === accumulator && row.value !== "''";
    const result = append ? row.value : (row.output ?? 'NULL');
    const state = columns.map((key) =>
      !append && key === row.key ? row.value : key
    );
    if (accumulator) {
      state.unshift(
        !append && row.key === accumulator ? 'ut_line + 1' : 'ut_line'
      );
    }
    lines.push(
      '  UNION ALL',
      `  SELECT ut_tick + 1, ${[next, result, ...state].join(', ')}`,
      `  FROM ut_run WHERE ut_pc = ${i}`
    );
  }
  return [
    ...lines,
    ')',
    accumulator
      ? "SELECT group_concat(ut_row, '' ORDER BY ut_tick) FROM ut_run WHERE ut_row IS NOT NULL GROUP BY ut_line ORDER BY ut_line;"
      : 'SELECT ut_row FROM ut_run WHERE ut_row IS NOT NULL ORDER BY ut_tick;',
  ].join('\n');
}

export function directScript(main, functions) {
  return (
    literalWrites(main) ??
    reverseFile(main) ??
    printFile(main) ??
    fileCopy(main) ??
    argumentsQuery(main) ??
    lineScript(main, functions)
  );
}

// SQLite's shell normally terminates every result row with a newline.
// Restore its row separator immediately after each unterminated write.
function literalWrites(main) {
  if (!main.some(({ kind }) => kind === 'print')) {
    return;
  }
  const lines = [];
  for (const { kind, value } of main) {
    if (!['print', 'print-line'].includes(kind) || value?.[0] !== 'text') {
      return;
    }
    const literal = quote(value[1]);
    if (kind === 'print') {
      lines.push(
        '.separator "|" ""',
        `SELECT ${literal};`,
        '.separator "|" "\\n"'
      );
    } else {
      lines.push(`SELECT ${literal};`);
    }
  }
  return `${lines.join('\n')}\n`;
}

const matches = (term, kind, value) => term?.[0] === kind && term[1] === value;
const refersTo = (term, binding) => matches(term, 'name', binding[1]);

// A SELECT in the SQLite shell truncates a text cell at an embedded NUL.
// ut_emit writes an explicit byte count. UPDATE discards its NULL result.
function printFile(main) {
  const [read, output] = main;
  if (
    main.length === 2 &&
    read.kind === 'declare' &&
    read.value[0] === 'read-file' &&
    read.value[1].path?.[0] === 'text' &&
    output.kind === 'print-line' &&
    refersTo(output.value, read.name)
  ) {
    const path = quote(read.value[1].path[1]);
    return `SAVEPOINT ut_script;
CREATE TEMP TABLE file_data(value TEXT NOT NULL, status INTEGER); INSERT INTO file_data (value) VALUES (CAST(readfile(${path}) AS TEXT)); UPDATE file_data SET status = ut_emit(value);
DROP TABLE file_data;
RELEASE ut_script;
`;
  }
}
function fileCopy(main) {
  const [read, write] = main;
  if (
    main.length === 2 &&
    read.kind === 'declare' &&
    write.kind === 'evaluate' &&
    refersTo(write.expression[1].contents, read.name) &&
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
    read.kind === 'declare' &&
    read.value?.[0] === 'process-arguments' &&
    matches(read.value[1].includeProgram, 'bool', false) &&
    write.kind === 'for' &&
    !write.step &&
    matches(write.start, 'number', '0') &&
    write.last[0] === 'subtract' &&
    matches(write.last[1].right, 'number', '1') &&
    write.last[1].left[0] === 'length' &&
    refersTo(write.last[1].left[1].array, read.name)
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
    refersTo(item.value[1].array, read.name) &&
    refersTo(item.value[1].index, write.variable) &&
    output.kind === 'print-line' &&
    refersTo(output.value, item.name)
  ) {
    return "SELECT value FROM json_each(coalesce(:ut_arguments, '[]')) ORDER BY key;\n";
  }
}

function reversedRange(loop, lines) {
  return (
    loop.kind === 'for-stepped' &&
    !refersTo(loop.variable, lines) &&
    matches(loop.step, 'number', '-1') &&
    matches(loop.end, 'number', '-1') &&
    loop.start[0] === 'subtract' &&
    matches(loop.start[1].right, 'number', '1') &&
    loop.start[1].left[0] === 'length' &&
    refersTo(loop.start[1].left[1].array, lines)
  );
}

function reverseFile(main) {
  const [read, loop] = main;
  if (
    main.length !== 2 ||
    read.kind !== 'declare' ||
    read.value[0] !== 'read-file-lines' ||
    read.value[1].path?.[0] !== 'text' ||
    !reversedRange(loop, read.name)
  ) {
    return;
  }
  const [output] = loop.body;
  if (
    loop.body.length === 1 &&
    output.kind === 'print-line' &&
    output.value[0] === 'element' &&
    refersTo(output.value[1].array, read.name) &&
    refersTo(output.value[1].index, loop.variable)
  ) {
    const path = quote(read.value[1].path[1]);
    // Split bytes so that an embedded NUL does not end a line. An empty
    // file has no rows, whereas a single LF yields one empty string.
    return `SAVEPOINT ut_script;
CREATE TEMP TABLE file_data(value BLOB NOT NULL, status INTEGER); INSERT INTO file_data(value) VALUES (CAST(replace(CAST(readfile(${path}) AS TEXT), char(13, 10), char(10)) AS BLOB)); WITH RECURSIVE lines_data(i, rest, v_remaining) AS (SELECT 0, value, NULL FROM file_data UNION ALL SELECT i + 1, CASE WHEN instr(rest, CAST(char(10) AS BLOB)) > 0 THEN substr(rest, instr(rest, CAST(char(10) AS BLOB)) + 1) END, CAST(CASE WHEN instr(rest, CAST(char(10) AS BLOB)) = 0 THEN rest ELSE substr(rest, 1, instr(rest, CAST(char(10) AS BLOB)) - 1) END AS TEXT) FROM lines_data WHERE length(rest) > 0) UPDATE file_data SET status = (SELECT ut_emit(group_concat(v_remaining, char(10))) FROM (SELECT v_remaining FROM lines_data WHERE i > 0 ORDER BY i DESC) HAVING count(*) > 0);
DROP TABLE file_data;
RELEASE ut_script;
`;
  }
}

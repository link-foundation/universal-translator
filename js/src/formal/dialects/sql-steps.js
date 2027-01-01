// One pulse advances one instruction. Only the caller updates tick, so a
// loop never consumes SQLite's recursive trigger stack. Each invocation
// owns its TEMP schema and has the same frame, output and return tables
// as a single UPDATE fragment.
import { block, node } from '../../meta/tree.js';
import { readFrame, writeFrame } from './sql-frame.js';

const start = 'CREATE TEMP TABLE "ut_run" ("pc" TEXT, "tick" INTEGER);';
const cursor =
  'CREATE TEMP TABLE "ut_cursor" ("id" TEXT PRIMARY KEY, "items", "i" INTEGER);';
const go = 'UPDATE "ut_run" SET "pc" = ';
const branch = `${go}(SELECT iif(`;
const jump = (id) => `${go}'${id}';`;
const choose = (condition, yes, no) =>
  `${branch}${condition}, '${yes}', '${no}') FROM "ut_frame");`;
const column = (name) => /^[a-zA-Z_][a-zA-Z0-9_]*$/u.test(name);
const update = 'UPDATE "ut_frame" SET "';
const prefix = 'UPDATE "ut_frame" AS "ut_declare" SET "';
const mutable = 'UPDATE OR FAIL "ut_frame" SET "';
const constant = 'UPDATE OR ABORT "ut_frame" SET "';
const bare = 'INSERT INTO "ut_return" DEFAULT VALUES;';
const exit = 'INSERT INTO "ut_return" VALUES (NULL);';
const each = 'INSERT OR REPLACE INTO "ut_cursor" SELECT ';
const invocation = 'CREATE TEMP TABLE "ut_fn_';
const on = ' AFTER UPDATE OF "tick" ON "ut_run" WHEN NEW."pc" = ';
const controls = new Set(['If', 'While', 'CountingLoop', 'ForEach']);
const limit = 128;

function entry(fn) {
  const names = fn.parameters.map((p) => p.name);
  if (
    !column(fn.name) ||
    !names.length ||
    !names.every(column) ||
    fn.comments?.length ||
    fn.annotations?.length ||
    fn.parameters.some((p) => p.annotations?.length)
  ) {
    return;
  }
  const columns = names.map((n) => `"${n}"`).join(', ');
  const bindings = names.map((n) => `"${n}" = NEW."${n}"`).join(', ');
  return [
    `${invocation}${fn.name}" (${columns});`,
    `CREATE TEMP TRIGGER "ut_enter" AFTER INSERT ON "ut_fn_${fn.name}" BEGIN`,
    `UPDATE "ut_frame" SET ${bindings};`,
    jump('1'),
    'END;',
  ];
}

function action(item, write) {
  const sql = writeFrame(item, write);
  if (!sql || /[\r\n]/u.test(sql)) {
    return;
  }
  if (item.kind === 'Evaluate') {
    return `SELECT ${sql} FROM "ut_frame";`;
  }
  if (sql === bare) {
    return exit;
  }
  if (item.kind === 'Declaration') {
    return (item.mutable ? mutable : constant) + sql.slice(prefix.length);
  }
  return sql;
}

export function writeSteps(item, write, validIndex) {
  const fn = item.kind === 'Function';
  if (!fn && !controls.has(item.kind)) {
    return;
  }
  const header = fn ? entry(item) : [];
  if (!header) {
    return;
  }
  const lines = [];
  let count = 0;
  let cursors = false;
  function emit(type, id, ...commands) {
    lines.push(
      `CREATE TEMP TRIGGER "ut_${type}_${id}"${on}'${id}' BEGIN`,
      ...commands,
      'END;'
    );
  }
  function sequence(body, path, next, depth) {
    const items = body.statements;
    return (
      items.length > 0 &&
      items.every((part, i) =>
        step(
          part,
          path + (i + 1),
          i + 1 === items.length ? next : path + (i + 2),
          depth + 1
        )
      )
    );
  }
  function conditional(part, id, next, depth, body, first) {
    const condition = write(part.condition);
    if (!condition || /[\r\n]/u.test(condition)) {
      return false;
    }
    if (part.kind === 'While') {
      emit('while', id, choose(condition, first, next));
      return sequence(part.body, body, id, depth);
    }
    const alt = part.otherwise;
    const nested = alt?.kind === 'If';
    const other = `${id}_e`;
    emit(
      nested ? 'elif' : alt ? 'else' : 'if',
      id,
      choose(condition, first, alt ? `${other}1` : next)
    );
    return (
      sequence(part.then, body, next, depth) &&
      (!alt || sequence(nested ? block([alt]) : alt, other, next, depth))
    );
  }
  function loop(part, id, next, depth, body, first) {
    const name = part.variable;
    if (!column(name) || part.step) {
      return false;
    }
    const test = `${id}_test`,
      advance = `${id}_next`;
    if (part.kind === 'ForEach') {
      const array = write(part.array);
      if (!array || /[\r\n]/u.test(array)) {
        return false;
      }
      cursors = true;
      const row = `FROM "ut_cursor" WHERE "id" = '${id}'`;
      emit(
        'each',
        id,
        `${each}'${id}', ${array}, 0 FROM "ut_frame";`,
        jump(test)
      );
      emit(
        'test',
        test,
        `${go}(SELECT iif("i" < json_array_length("items"), '${id}_load', '${next}') ${row});`
      );
      emit(
        'load',
        `${id}_load`,
        `${update}${name}" = (SELECT json_extract("items", printf('$[%d]', "i")) ${row});`,
        jump(first)
      );
      emit(
        'next',
        advance,
        `UPDATE "ut_cursor" SET "i" = "i" + 1 WHERE "id" = '${id}';`,
        jump(test)
      );
    } else {
      const initial = write(part.start),
        end = write(part.end);
      if (!initial || !end || /[\r\n]/u.test(initial + end)) {
        return false;
      }
      emit('for', id, `${update}${name}" = ${initial};`, jump(test));
      emit('test', test, choose(`"${name}" < ${end}`, first, next));
      emit('next', advance, `${update}${name}" = "${name}" + 1;`, jump(test));
    }
    return sequence(part.body, body, advance, depth);
  }
  function step(part, id, next, depth) {
    if (++count > limit || depth > 16) {
      return false;
    }
    const body = `${id}_b`;
    const first = `${body}1`;
    if (part.kind === 'If' || part.kind === 'While') {
      return conditional(part, id, next, depth, body, first);
    }
    if (part.kind === 'CountingLoop' || part.kind === 'ForEach') {
      return loop(part, id, next, depth, body, first);
    }
    if (
      part.kind === 'IndexAssignment' &&
      validIndex &&
      !validIndex(part.index)
    ) {
      return false;
    }
    const sql = action(part, write);
    if (!sql) {
      return false;
    }
    emit('do', id, sql, jump(part.kind === 'Return' ? '' : next));
    return true;
  }
  if (!sequence(fn ? item.body : block([item]), '', '', 0)) {
    return;
  }
  return [
    start,
    `INSERT INTO "ut_run" VALUES ('${fn ? '' : '1'}', 0);`,
    ...(cursors ? [cursor] : []),
    ...header,
    ...lines,
  ].join('\n');
}

// Only accept the exact connections emitted for structured control flow.
// Recompilation checks all destinations, branches, cursors and side effects.
function readAction(line, read) {
  if (line === exit) {
    return node('Return');
  }
  for (const op of [constant, mutable]) {
    if (line.startsWith(op)) {
      const part = readFrame(prefix + line.slice(op.length), read);
      if (part?.kind === 'Declaration') {
        return { ...part, mutable: op === mutable };
      }
      return;
    }
  }
  if (line.startsWith('SELECT ') && line.endsWith(' FROM "ut_frame";')) {
    const expression = read(line.slice(7, -' FROM "ut_frame";'.length));
    return expression && node('Evaluate', { expression });
  }
  return readFrame(line, read);
}

export function readSteps(sql, read, write) {
  if (!sql.startsWith(start)) {
    return;
  }
  const lines = sql.split('\n');
  if (lines.length > limit * 16 + 10) {
    return;
  }
  let i = lines[2] === cursor ? 3 : 2;
  let fn;
  if (lines[i]?.startsWith(invocation)) {
    const [name, params] = lines[i].slice(invocation.length).split('" ("');
    if (!params || !column(name)) {
      return;
    }
    const names = params.slice(0, -'");'.length).split('", "');
    if (!names.every(column)) {
      return;
    }
    fn = {
      name,
      parameters: names.map((name) => ({ name, type: 'integer' })),
      comments: [],
    };
    i += 5;
  }
  function condition(line) {
    return line.slice(
      branch.length,
      line.lastIndexOf(", '", line.lastIndexOf(", '") - 1)
    );
  }
  function sequence(path, depth) {
    const items = [];
    while (items.length < limit) {
      const id = path + (items.length + 1);
      const line = lines[i];
      if (!line?.endsWith(`${on}'${id}' BEGIN`)) {
        break;
      }
      const type = line.split('_')[1];
      const item = step(type, id, depth + 1);
      if (!item) {
        return;
      }
      items.push(item);
    }
    return items.length ? block(items) : undefined;
  }
  function conditional(line, type, id, depth) {
    const test = read(condition(line));
    i += 3;
    const body = sequence(`${id}_b`, depth);
    if (!test || !body) {
      return;
    }
    if (type === 'while') {
      return node('While', { condition: test, body });
    }
    const result = node('If', { condition: test, then: body });
    if (type !== 'if') {
      const other = sequence(`${id}_e`, depth);
      if (!other) {
        return;
      }
      result.otherwise = type === 'elif' ? other.statements[0] : other;
    }
    return result;
  }
  function step(type, id, depth) {
    if (depth > 16 || !lines[i + 1]) {
      return;
    }
    const line = lines[i + 1];
    if (type === 'do') {
      i += 4;
      return readAction(line, read);
    }
    if (['if', 'else', 'elif', 'while'].includes(type)) {
      return conditional(line, type, id, depth);
    }
    if (type === 'for' && lines[i + 5]) {
      const endName = line.indexOf('" = ', update.length);
      const variable = line.slice(update.length, endName);
      const initial = read(line.slice(endName + 4, -1));
      const end = read(condition(lines[i + 5]).slice(variable.length + 5));
      i += 11;
      const body = sequence(`${id}_b`, depth);
      if (initial && end && body) {
        return node('CountingLoop', { variable, start: initial, end, body });
      }
    }
    if (type === 'each' && lines[i + 8]) {
      const array = read(
        line.slice(each.length + id.length + 4, -', 0 FROM "ut_frame";'.length)
      );
      const variable = lines[i + 8].slice(update.length).split('"')[0];
      i += 15;
      const body = sequence(`${id}_b`, depth);
      if (array && body) {
        return node('ForEach', { variable, array, body });
      }
    }
  }
  const result = sequence('', 0);
  if (!result || i !== lines.length) {
    return;
  }
  const item = fn
    ? node('Function', { ...fn, body: result })
    : result.statements[0];
  return writeSteps(item, write) === sql ? item : undefined;
}

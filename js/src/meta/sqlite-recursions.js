// Match the complete typed body. Only declared bounds, text constants and
// names are variable, and every extra operation rejects the specialization.
import native from '../../../data/runtime/sqlite-native.json' with { type: 'json' };
import rules from '../../../data/runtime/sqlite-recursions.json' with { type: 'json' };
import { capture, liftPattern } from './sqlite-lookup.js';
import { sameMeaning } from './tree.js';
const slot = /(@[a-z]+)/gu;
function validLiteral(v, range) {
  return (
    typeof v === 'string' &&
    /^[ -~]+$/u.test(v) &&
    !v.includes('\\') &&
    (range === 'char'
      ? v.length === 1 && v !== "'"
      : v.length <= 256 && !v.includes('"'))
  );
}
function validReceivers(values) {
  // Member calls must refer to the same receiver as its declaration.
  for (const [key, name] of Object.entries(values)) {
    if (key.startsWith('$') && key.includes('.')) {
      const dot = key.indexOf('.');
      if (name !== values[key.slice(0, dot)] + key.slice(dot)) {
        return false;
      }
    }
  }
  return true;
}
function valid(rule, values) {
  if (!validReceivers(values)) {
    return false;
  }
  if (Object.hasOwn(rule.ranges, '@request')) {
    const encoder = new globalThis.TextEncoder();
    if (
      encoder.encode(values['@request']).length !== values['@received'] ||
      encoder.encode(values['@response']).length !== values['@replied']
    ) {
      return false;
    }
  }
  if (
    (Object.hasOwn(rule.ranges, '@argc') &&
      Math.max(values['@first'], values['@second']) >= values['@argc']) ||
    (Object.hasOwn(rule.ranges, '@position') &&
      values['@position'] > values['@message']?.length) ||
    (Object.hasOwn(rule.ranges, '@index') &&
      Object.hasOwn(rule.ranges, '@count') &&
      values['@index'] >= values['@count'])
  ) {
    return false;
  }
  return Object.entries(rule.ranges).every(([k, range]) => {
    const v = values[k];
    if (range === 'operation') {
      return ['multiply', 'add', 'subtract'].includes(v);
    }
    if (range === 'char' || range === 'ascii') {
      return validLiteral(v, range);
    }
    if (range === 'text') {
      return (
        typeof v === 'string' &&
        v.length <= (rule.repeat ? 4096 : 256) &&
        !/[\p{Cc}\p{Cs}]/u.test(v)
      );
    }
    return (
      Number.isInteger(v) && !Object.is(v, -0) && v >= range[0] && v <= range[1]
    );
  });
}
function render(rule, values) {
  return `${rule.query.join('\n')}\n`.replaceAll(slot, (k) =>
    typeof values[k] === 'string'
      ? `'${values[k].replaceAll("'", "''")}'`
      : String(values[k])
  );
}
function assemble(rule, rows) {
  if (!rows.length || rows.length > 64 || (!rule.repeat && rows.length !== 1)) {
    return;
  }
  const program = liftPattern(rule.program, rows[0]);
  program.main.statements = [];
  let sql = '';
  for (const row of rows) {
    const part = liftPattern(rule.program, row);
    if (!sameMeaning(part.functions, program.functions)) {
      return;
    }
    program.main.statements.push(...part.main.statements);
    sql += render(rule, row);
  }
  if (sql.length > 1000000) {
    return;
  }
  return { program, sql, capabilities: [...rule.capabilities] };
}
function match(rule, program) {
  if (program.functions.length !== rule.program.functions.length) {
    return;
  }
  const items = program.main.statements.filter(
    ({ kind }) => !['Blank', 'Comment'].includes(kind)
  );
  const bodies = rule.repeat ? items.map((item) => [item]) : [items];
  const rows = [];
  for (const statements of bodies) {
    const actual = { ...program, main: { ...program.main, statements } };
    const values = {};
    if (
      !capture(rule.program, actual, values) ||
      !valid(rule, values) ||
      !sameMeaning(actual, liftPattern(rule.program, values))
    ) {
      return;
    }
    rows.push(
      Object.fromEntries(
        Object.entries(values).filter(([k]) => k.startsWith('@'))
      )
    );
  }
  return assemble(rule, rows);
}
export function planRecursion(program) {
  if (
    !program.functions ||
    !program.main?.statements ||
    program.main.statements.length > 64
  ) {
    return;
  }
  if (
    !program.imports?.length &&
    !program.functions.length &&
    program.main.statements[0]?.value?.kind !== 'ProcessArguments'
  ) {
    return;
  }
  for (const rule of program.imports?.length ? native : rules) {
    const result = match(rule, program);
    if (result) {
      return result;
    }
  }
}
function readRow(source, rule) {
  const values = {};
  for (const token of `${rule.query.join('\n')}\n`.split(slot)) {
    if (!token.startsWith('@')) {
      if (!source.startsWith(token)) {
        return;
      }
      source = source.slice(token.length);
      continue;
    }
    const text = typeof rule.ranges[token] === 'string';
    const literal = (
      text ? /^'(?:[^']|'')*'/u : /^-?(?:0|[1-9][0-9]{0,6})/u
    ).exec(source)?.[0];
    if (!literal) {
      return;
    }
    const value = text
      ? literal.slice(1, -1).replaceAll("''", "'")
      : Number(literal);
    if (Object.hasOwn(values, token) && values[token] !== value) {
      return;
    }
    values[token] = value;
    source = source.slice(literal.length);
  }
  if (valid(rule, values)) {
    return { values, source };
  }
}
export function readRecursion(source) {
  if (source.length > 1000000) {
    return;
  }
  const rule =
    native.find((r) => source.startsWith(r.query[0])) ??
    rules.find((r) => source.startsWith(r.query[0]));
  if (!rule) {
    return;
  }
  const rows = [];
  let remaining = source;
  while (remaining && rows.length < 64) {
    const row = readRow(remaining, rule);
    if (!row) {
      return;
    }
    rows.push(row.values);
    remaining = row.source;
  }
  const result = assemble(rule, rows);
  if (result?.sql === source) {
    return result.program;
  }
}

// An enclosing SQLite script supplies a single row with one column per
// binding. Keep the output and return value in separate relations so a
// caller can distinguish an early return (even a bare one) from output.
import { node } from '../../meta/tree.js';
import { neutralName, spellName } from '../names.js';

const declare = 'UPDATE "ut_frame" AS "ut_declare" SET "';
const assign = 'UPDATE "ut_frame" SET "';
const bare = 'INSERT INTO "ut_return" DEFAULT VALUES;';
const result = 'INSERT INTO "ut_return" ("value") SELECT ';
const output = 'INSERT INTO "ut_output" ("line") SELECT ';
const from = ' FROM "ut_frame";';
const column = (name) => /^[A-Za-z_][A-Za-z0-9_]*$/u.test(name);
const truth = ", 'true', 'false')";
const predicates = new Set([
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
  'and',
  'or',
  'not',
]);

function booleanValue(value) {
  return (
    value?.kind === 'Boolean' ||
    predicates.has(value?.operator) ||
    value?.operation === 'map-has'
  );
}

function lineValue(sql, read) {
  if (sql.startsWith('iif(') && sql.endsWith(truth)) {
    const value = read(sql.slice(4, -truth.length));
    return booleanValue(value) ? value : undefined;
  }
  const value = read(sql);
  return booleanValue(value) ? undefined : value;
}

function update(source, prefix, read) {
  const end = source.indexOf('" = ', prefix.length);
  if (end < 0 || !source.endsWith(';')) {
    return undefined;
  }
  const name = source.slice(prefix.length, end);
  if (!column(name)) {
    return undefined;
  }
  const declaration = prefix === declare;
  const value = read(source.slice(end + 4, -1), declaration ? undefined : name);
  if (!value || value.kind === 'IndexAssignment') {
    return value;
  }
  if (!declaration) {
    return node('Assignment', { name, operator: '=', value });
  }
  const binding = neutralName(name);
  return spellName(binding, 'camel') === name
    ? node('Declaration', { name: binding, mutable: false, value })
    : undefined;
}

export function readFrame(source, read) {
  const sql = source.trim();
  if (sql === bare) {
    return node('Return');
  }
  for (const prefix of [declare, assign]) {
    if (sql.startsWith(prefix)) {
      return update(sql, prefix, read);
    }
  }
  for (const prefix of [output, result]) {
    if (sql.startsWith(prefix) && sql.endsWith(from)) {
      const body = sql.slice(prefix.length, -from.length);
      const value = prefix === output ? lineValue(body, read) : read(body);
      if (!value) {
        return undefined;
      }
      return prefix === result
        ? node('Return', { value })
        : node('Print', { value, newline: true });
    }
  }
  const expression = read(sql);
  return expression && node('Evaluate', { expression });
}

export function writeFrame(item, write) {
  if (item.kind === 'Evaluate') {
    return write(item.expression);
  }
  if (item.kind === 'Return' && !item.value) {
    return bare;
  }
  const value = item.value?.kind && write(item.value);
  if (!value) {
    return undefined;
  }
  return writeStatement(item, value, write);
}

function writeStatement(item, value, write) {
  switch (item.kind) {
    case 'Print': {
      const line = booleanValue(item.value) ? `iif(${value}${truth}` : value;
      return item.newline ? output + line + from : undefined;
    }
    case 'Return':
      return result + value + from;
    case 'Declaration': {
      const name = spellName(neutralName(item.name), 'camel');
      return column(name) && neutralName(name) === neutralName(item.name)
        ? `${declare}${name}" = ${value};`
        : undefined;
    }
    case 'Assignment':
      return item.operator === '=' && column(item.name)
        ? `${assign}${item.name}" = ${value};`
        : undefined;
    case 'IndexAssignment': {
      const index = write(item.index);
      return index && column(item.name)
        ? `${assign}${item.name}" = json_replace("${item.name}", printf('$[%d]', ${index}), ${value});`
        : undefined;
    }
  }
}

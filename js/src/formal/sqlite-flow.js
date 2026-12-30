import { mappedText } from '../translation/emission-map.js';
import { expressionOrigins } from '../translation/source-origins.js';
import {
  flowGuard,
  flowOutput,
  flowLimit,
  flowStepLimit,
  flowBindingLimit,
  liftIntegerFlow,
} from '../meta/sqlite-flow.js';
import { vectorTerm, vectorUpdate } from '../meta/sqlite-vector.js';
import { node } from '../meta/tree.js';
import { asciiLowercase } from '../meta/names.js';

const column = (key) => `v_${key.replaceAll('-', '_')}`;
const projection =
  'SELECT ut_row FROM ut_run WHERE ut_row IS NOT NULL ORDER BY ut_tick';
const groupEnd =
  'FROM ut_run WHERE ut_row IS NOT NULL GROUP BY ut_line ORDER BY ut_line';
const groupedProjection = `SELECT group_concat(ut_row, '' ORDER BY ut_tick) ${groupEnd}`;
const fields = ['ut_tick', 'ut_pc', 'ut_row'];

export function writeIntegerFlow({ names, steps, grouped }, render, quote) {
  const part = (item) => {
    if (item.kind === 'ArrayLiteral' && item.elements[0]?.kind === 'Text') {
      return `json_array(${item.elements.map((v) => quote(v.value)).join(', ')})`;
    }
    return item.kind === 'Text' ? quote(item.value) : render(item, column);
  };
  const output = (item) =>
    item.operator === 'realDivide'
      ? `printf('%.14g', (${part(item.left)} / 16.0))`
      : item.kind === 'Interpolation'
        ? `printf('${'%s'.repeat(item.parts.length)}', ${item.parts.map(output).join(', ')})`
        : part(item);
  const guard = (test) =>
    test.kind === 'Boolean' ? Number(test.value) : render(test, column);
  const columns = names.map(column);
  if (grouped) {
    columns.unshift('ut_line');
  }
  const lines = [
    `WITH RECURSIVE ut_run(${[...fields, ...columns].join(', ')}) AS (`,
    `  VALUES (0, 0, NULL${', 0'.repeat(columns.length)})`,
  ];
  for (const [index, row] of steps.entries()) {
    const next = row.guard
      ? `CASE WHEN ${guard(row.guard)} THEN ${index + 1} ELSE ${row.next} END`
      : row.next;
    const append = grouped && row.value?.kind === 'Interpolation';
    const result =
      row.value && (!row.key || append) ? output(row.value) : 'NULL';
    const updates = names.map((key) =>
      key === row.key && !append ? output(row.value) : column(key)
    );
    if (grouped) {
      updates.unshift(row.value?.kind === 'Text' ? 'ut_line + 1' : 'ut_line');
    }
    lines.push(
      '  UNION ALL',
      mappedText(
        `  SELECT ut_tick + 1, ${next}, ${[result, ...updates].join(', ')}`,
        undefined,
        expressionOrigins(row.value ?? row.guard)
      ),
      `  FROM ut_run WHERE ut_pc = ${index}`
    );
  }
  return [...lines, ')', `${grouped ? groupedProjection : projection};`];
}

function consume(parser, words) {
  for (const word of words.split(' ')) {
    while (parser.peek().type === 'newline') {
      parser.next();
    }
    if (
      /^\d+$/u.test(word) &&
      parser.peek().type === 'number' &&
      parser.peek().value === word
    ) {
      parser.next();
    } else {
      parser.expect(word.toLowerCase());
    }
  }
}

function destination(parser, fail) {
  const token = parser.next();
  if (
    token.type !== 'number' ||
    !/^(?:0|[1-9]\d*)$/u.test(token.value) ||
    Number(token.value) > flowLimit
  ) {
    fail('expected a bounded integer successor');
  }
  return Number(token.value);
}

function readUpdate(term, key, scope, fail) {
  const string =
    term.kind === 'Text' ||
    (term.kind === 'Call' &&
      asciiLowercase(term.callee) === 'printf' &&
      term.arguments[0]?.value !== '[%s%d]' &&
      term.arguments[1]?.callee?.toLowerCase() !== 'rtrim');
  return string
    ? vectorTerm(term, scope, fail, true, flowOutput)
    : vectorUpdate(term, key, scope, fail, true);
}

function readProjection(parser, scope, fail, grouped, step) {
  let result;
  if (!parser.accept('null')) {
    result = vectorTerm(parser.expression(), scope, fail, true, flowOutput);
  }
  let start = false;
  if (grouped) {
    consume(parser, ', ut_line');
    start = Boolean(parser.accept('+'));
    if (start) {
      consume(parser, '1');
    }
    if (result?.kind === 'Interpolation') {
      const prefix = result.parts[0];
      if (prefix.kind !== 'Name' || !scope.has(column(prefix.name))) {
        fail('expected a SQLite line accumulator');
      }
      step.key = prefix.name;
    }
  }
  if (result) {
    step.value = result;
  }
  return start;
}

function readUpdates(parser, scope, fail, grouped, step) {
  const start = readProjection(parser, scope, fail, grouped, step);
  for (const [id, key] of scope) {
    parser.expect(',');
    const term = parser.expression();
    if (
      term.kind === 'Name' &&
      !term.parts &&
      asciiLowercase(term.name) === id
    ) {
      continue;
    }
    if (step.value) {
      fail('multiple updates in one transition');
    }
    step.key = key;
    step.value = readUpdate(term, key, scope, fail);
    if (grouped && step.value.kind === 'Interpolation') {
      fail('unexpected stored SQLite fragment');
    }
  }
  if (grouped && start !== (step.value?.kind === 'Text')) {
    fail('expected line increment only at initialization');
  }
}

function transition(parser, index, scope, fail, grouped) {
  consume(parser, 'ALL SELECT ut_tick + 1 ,');
  let guard;
  if (parser.accept('case')) {
    consume(parser, 'WHEN');
    const test = parser.expression();
    guard =
      test.kind === 'Number' &&
      test.type !== 'real' &&
      [0, 1].includes(test.value)
        ? node('Boolean', { value: test.value === 1 })
        : vectorTerm(test, scope, fail, true, flowGuard);
    consume(parser, `THEN ${index + 1} ELSE`);
  }
  const next = destination(parser, fail);
  consume(parser, guard ? 'END ,' : ',');
  const step = { next };
  if (guard) {
    step.guard = guard;
  }
  readUpdates(parser, scope, fail, grouped, step);
  if (guard && step.value) {
    fail('unexpected write at a guard');
  }
  consume(parser, `FROM ut_run WHERE ut_pc = ${index}`);
  return step;
}

export function readIntegerFlow(parser, columns, fail) {
  const grouped = columns[fields.length] === 'ut_line';
  const header = grouped ? [...fields, 'ut_line'] : fields;
  const names = columns
    .slice(header.length)
    .map((id) => id.slice(2).replaceAll('_', '-'));
  if (
    columns.length < fields.length ||
    names.length > flowBindingLimit ||
    [...header, ...names.map(column)].some((id, i) => columns[i] !== id)
  ) {
    fail('invalid integer flow columns');
  }
  const scope = new Map(names.map((key) => [column(key), key]));
  consume(
    parser,
    `VALUES ( 0 , 0 , NULL${' , 0'.repeat(names.length + Number(grouped))} )`
  );
  const steps = [];
  const limit = flowStepLimit(names.length);
  for (;;) {
    while (parser.peek().type === 'newline') {
      parser.next();
    }
    if (!parser.accept('union')) {
      break;
    }
    if (steps.length === limit) {
      fail('too many integer transitions');
    }
    steps.push(transition(parser, steps.length, scope, fail, grouped));
  }
  if (grouped) {
    consume(parser, ') SELECT group_concat ( ut_row ,');
    const separator = parser.expression();
    if (separator.kind !== 'Text' || separator.value !== '') {
      fail('expected an empty fragment separator');
    }
    consume(parser, `ORDER BY ut_tick ) ${groupEnd}`);
  } else {
    consume(parser, `) ${projection}`);
  }
  parser.endStatement();
  return liftIntegerFlow({ names, steps, grouped }, fail);
}

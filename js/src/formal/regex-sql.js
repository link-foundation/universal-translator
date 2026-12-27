// SQLite exposes the predicate as a query with a named text parameter.
// Scan hex bytes so a NUL cannot truncate a subject before the end check.
// Every byte of a non-ASCII scalar breaks the run of matching ASCII bytes.
import { block, name, node } from '../meta/tree.js';
import { sourceTree } from '../translation/source-syntax.js';
import { parseRegexPattern } from './regex-pattern.js';

const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/u;
const hex = (n) => n.toString(16).padStart(2, '0').toUpperCase();
const prefix = '-- Regex predicate ';

function render(raw, parameter, result) {
  const pattern = parseRegexPattern(raw);
  const byte = 'substr(bytes, pos * 2 + 1, 2)';
  const tests = pattern.ranges.map(([lo, hi]) =>
    lo === hi
      ? `${byte} = '${hex(lo)}'`
      : `${byte} BETWEEN '${hex(lo)}' AND '${hex(hi)}'`
  );
  const conditions = [`run >= ${pattern.min}`];
  if (pattern.start) {
    conditions.push('run = pos');
  }
  if (pattern.end) {
    conditions.push('pos * 2 = length(bytes)');
  }
  if (pattern.start && pattern.end && pattern.max !== null) {
    conditions.push(`run <= ${pattern.max}`);
  }
  return [
    prefix + raw,
    'WITH RECURSIVE',
    `  input(bytes) AS (VALUES (hex(CAST(:${parameter} AS BLOB)))),`,
    '  scan(pos, run) AS (',
    '    SELECT 0, 0',
    '    UNION ALL',
    `    SELECT pos + 1, CASE WHEN ${tests.join(' OR ')} THEN run + 1 ELSE 0 END`,
    '    FROM scan, input WHERE pos * 2 < length(bytes)',
    '  )',
    `SELECT EXISTS (SELECT 1 FROM scan, input WHERE ${conditions.join(' AND ')}) AS "${result}";`,
    '',
  ].join('\n');
}

function literal(item) {
  return item?.kind === 'Declaration' && item.value?.kind === 'RegexLiteral'
    ? item.value.value
    : undefined;
}

function functionPattern(fn, main) {
  const body = fn.body.statements;
  const last = body.at(-1);
  if (
    fn.parameters.length !== 1 ||
    last?.kind !== 'Return' ||
    last.value?.kind !== 'RegexTest' ||
    main.length + body.length > 2
  ) {
    return;
  }
  const parameter = fn.parameters[0].name;
  const [receiver, subject] = last.value.arguments;
  if (subject?.kind !== 'Name' || subject.name !== parameter) {
    return;
  }
  const binding = main[0] ?? (body.length === 2 ? body[0] : undefined);
  return receiverPattern(binding, receiver);
}

function receiverPattern(binding, receiver) {
  const raw = literal(binding);
  if (binding && !raw) {
    return;
  }
  if (
    receiver.kind === 'RegexLiteral' &&
    (!binding || raw === receiver.value)
  ) {
    return receiver.value;
  }
  return receiver.kind === 'Name' && receiver.name === binding?.name
    ? raw
    : undefined;
}

function isolatedQuery(program, target) {
  if (
    target !== 'sql' ||
    program.imports?.length ||
    program.definitions?.length ||
    program.comments?.length ||
    program.functions?.length > 1 ||
    !program.main
  ) {
    return false;
  }
  return true;
}

export function regexQuery(program, target) {
  if (!isolatedQuery(program, target)) {
    return;
  }
  const main = program.main.statements;
  const fn = program.functions?.[0];
  const raw = fn
    ? functionPattern(fn, main)
    : main.length === 1 && literal(main[0]);
  if (!raw) {
    return;
  }
  const parameter = fn ? fn.parameters[0].name : 'subject';
  const result = fn ? fn.name : main[0].name;
  if (identifier.test(parameter) && identifier.test(result)) {
    return render(raw, parameter, result);
  }
}

// Recover the predicate only after verifying the entire executable query.
// A changed bound, extra statement or mismatched comment invalidates it.
export function readRegexQuery(source, target) {
  if (target !== 'sql' || !source.startsWith(prefix)) {
    return;
  }
  const raw = source.slice(prefix.length, source.indexOf('\n'));
  const parameter = /CAST\(:(\w+) AS BLOB\)/u.exec(
    source.split('\n', 3)[2]
  )?.[1];
  const result = / AS "(\w+)";$/u.exec(source.trimEnd())?.[1];
  if (
    !parameter ||
    !result ||
    !identifier.test(parameter) ||
    !identifier.test(result) ||
    render(raw, parameter, result).trimEnd() !== source.trimEnd()
  ) {
    return;
  }
  const value = node('RegexTest', {
    arguments: [node('RegexLiteral', { value: raw }), name(parameter)],
  });
  const fn = node('Function', {
    name: result,
    parameters: [{ name: parameter, type: 'text' }],
    returnType: 'boolean',
    comments: [],
    body: block([node('Return', { value })]),
  });
  const program = node('Program', {
    imports: [],
    comments: [],
    functions: [fn],
    main: block(),
  });
  return { ...sourceTree(source, target, program), items: [fn] };
}

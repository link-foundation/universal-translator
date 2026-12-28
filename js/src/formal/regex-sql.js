// SQLite exposes the predicate as a query with a named text parameter.
// Scan hex bytes so a NUL cannot truncate a subject before the end check.
// CAST to BLOB uses the database encoding. Locate the low byte of each
// code unit using 'A' and require a zero high byte for UTF-16 ASCII.
import { block, name, node } from '../meta/tree.js';
import { sourceTree } from '../translation/source-syntax.js';
import { parseRegexPattern } from '../meta/regex-pattern.js';
import { identifier, planRegexQuery } from '../meta/sqlite-regex.js';

const hex = (n) => n.toString(16).padStart(2, '0').toUpperCase();
const prefix = '-- Regex predicate ';

function render(raw, parameter, result) {
  const pattern = parseRegexPattern(raw);
  const byte = 'substr(bytes, pos * width + low, 2)';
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
    conditions.push('pos * width = length(bytes)');
  }
  if (pattern.start && pattern.end && pattern.max !== null) {
    conditions.push(`run <= ${pattern.max}`);
  }
  return [
    prefix + raw,
    'WITH RECURSIVE',
    `  input(bytes, width, low) AS (SELECT hex(CAST(:${parameter} AS BLOB)),`,
    "    length(marker), CASE WHEN marker = '0041' THEN 3 ELSE 1 END",
    "    FROM (SELECT hex(CAST('A' AS BLOB)) AS marker)),",
    '  scan(pos, run) AS (',
    '    SELECT 0, 0',
    '    UNION ALL',
    '    SELECT pos + 1, CASE WHEN',
    "      (width = 2 OR substr(bytes, pos * width + 4 - low, 2) = '00')",
    `      AND (${tests.join(' OR ')}) THEN run + 1 ELSE 0 END`,
    '    FROM scan, input WHERE pos * width < length(bytes)',
    '  )',
    `SELECT EXISTS (SELECT 1 FROM scan, input WHERE ${conditions.join(' AND ')}) AS "${result}";`,
    '',
  ].join('\n');
}

export function regexQuery(program, target) {
  const plan = planRegexQuery(program, target);
  return plan && render(plan.raw, plan.parameter, plan.result);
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

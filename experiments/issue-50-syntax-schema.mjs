// Reproduce the initial semantic inventory; the resulting ontology data is
// maintained independently of wording variants.
import { writeFileSync } from 'node:fs';
import { naturalLanguage, templateKeys } from '../js/src/natural/catalog.js';
import { ioOperations } from '../js/src/meta/io.js';
const meanings = {
  function: 'Function',
  'function-without-parameters': 'Function',
  declare: 'Declaration',
  assign: 'Assignment',
  'print-line': 'Print',
  print: 'Print',
  'return-value': 'Return',
  return: 'Return',
  evaluate: 'Evaluate',
  nothing: 'Block',
  if: 'If',
  'else-if': 'If',
  else: 'If',
  while: 'While',
  for: 'CountingLoop',
  'for-each': 'ForEach',
  call: 'Call',
  'call-without-arguments': 'Call',
  array: 'ArrayLiteral',
  'new-array': 'NewArray',
  element: 'Index',
  length: 'Length',
  'set-element': 'IndexAssignment',
  join: 'concatenate',
  or: 'or',
  and: 'and',
  not: 'not',
  negate: 'negate',
  equal: 'equal',
  'not-equal': 'notEqual',
  less: 'less',
  'less-or-equal': 'lessOrEqual',
  greater: 'greater',
  'greater-or-equal': 'greaterOrEqual',
  add: 'add',
  subtract: 'subtract',
  multiply: 'multiply',
  divide: 'divide',
  remainder: 'remainder',
  increase: 'Assignment',
  decrease: 'Assignment',
  documentation: 'Documentation',
  'process-arguments': 'ProcessArguments',
  'objpak-string-set': 'SetLiteral',
  'set-insert': 'SetInsert',
  'prefix-update': 'Update',
  'postfix-update': 'Update',
  'sql-null': 'Null',
  'sql-binary': 'SqlBinary',
  'sql-between': 'SqlBetween',
  'sql-in': 'SqlIn',
  'sql-unary': 'SqlUnary',
  'sql-truth': 'SqlTruth',
};
for (const [kind, { name }] of ioOperations) {
  meanings[name] = kind;
}
const sort = {
  name: 'word',
  callee: 'word',
  variable: 'word',
  subject: 'word',
  parameters: 'parameters',
  elements: 'expressions',
  arguments: 'expressions',
};
const lines = [
  'natural-syntax:',
  '  algebra:',
  '    literal: syntax-literal',
  '    capture: syntax-capture',
  '    reference: syntax-reference',
  '    sequence: syntax-sequence',
  '    choice: syntax-choice',
  '  productions:',
];
for (const [key, variants] of Object.entries(
  naturalLanguage('english').templates
)) {
  const meaning =
    meanings[key] ?? (key.endsWith('query') ? 'Query' : 'Question');
  const captures = [
    ...new Set(
      variants.flatMap((text) =>
        [...text.matchAll(/\{([^}]+)\}/gu)].map((match) => match[1])
      )
    ),
  ];
  lines.push(
    `    ${key}:`,
    `      means: ${meaning}`,
    `      required: ${templateKeys.includes(key) ? 'yes' : 'no'}`,
    `      captures:${captures.length ? ` ${captures.map((key) => `(${key}: ${sort[key] ?? 'expression'})`).join(' ')}` : ''}`
  );
}
writeFileSync(
  new URL('./issue-50-syntax-inventory.lino', import.meta.url),
  `${lines.join('\n')}\n`
);

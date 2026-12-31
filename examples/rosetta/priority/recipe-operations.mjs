// Test-only spellings shared by ports of the Python fixture recipes.
// Only the small audited runtime helpers come from the production package.
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
export const symbols = {
  add: '+',
  subtract: '-',
  multiply: '*',
  divide: '/',
  remainder: '%',
  less: '<',
  'less-or-equal': '<=',
  greater: '>',
  'greater-or-equal': '>=',
  equal: '===',
  'not-equal': '!==',
  and: '&&',
  or: '||',
};
const operations = {
  'scalar-length': 'TextLength',
  'scalar-at': 'TextItem',
  'scalar-compare': 'TextCompare',
  'scalar-slice': 'TextSlice',
  'scalar-characters': 'TextCharacters',
  'format-integer-radix': 'FormatIntegerRadix',
  'parse-integer-radix': 'ParseIntegerRadix',
  'random-below': 'RandomBelow',
  trunc: 'Truncate',
  'integer-text': 'IntegerText',
};
export const files = new Set([
  'read-line',
  'read-character',
  'read-file',
  'read-file-lines',
  'read-file-bytes',
  'file-size',
  'is-file',
  'is-directory',
  'is-symlink',
  'list-directory',
  'real-path',
  'remove-file',
  'remove-directory',
  'make-directory',
  'write-file',
  'append-file',
  'write-file-bytes',
  'try-truncate-file',
  'rename-path',
]);

export function operation(id, language, helpers, comment) {
  if (!Object.hasOwn(operations, id)) {
    return id;
  }
  const fn = `ut_${id.replaceAll('-', '_')}`;
  const family =
    id === 'integer-text'
      ? 'I/O'
      : id === 'trunc'
        ? 'rounding'
        : id === 'random-below'
          ? 'bounded random'
          : id.endsWith('-radix')
            ? 'integer radix'
            : 'Unicode scalar';
  // The bounded draw implementation exposes the same replay ABI to C++
  // through its extern "C" declaration.
  const target = language === 'cpp' && id === 'random-below' ? 'c' : language;
  const body = runtime[target][operations[id]].replaceAll('@NAME@', fn);
  helpers.set(
    fn,
    `${comment} Universal Translator ${family} operation: ${fn}\n${body}`
  );
  return fn;
}

// A recipe parameter is a binding, never an arbitrary rendered expression.
// Keep parameter lists separate from the already rendered expression body.
export function lambdaSource(
  parameters,
  body,
  {
    open = 'function(',
    separator = ' { return ',
    end = '; }',
    captures = [],
  } = {}
) {
  for (const binding of [
    ...(parameters ? parameters.split(', ') : []),
    ...captures,
  ]) {
    if (!/^\$?[\p{L}_][\p{L}\p{M}\p{N}_]*$/u.test(binding)) {
      throw new Error(`Invalid closure binding ${binding}`);
    }
  }
  const uses = captures.length ? ` use (${captures.join(', ')})` : '';
  return [open, parameters, ')', uses, separator, body, end].join('');
}

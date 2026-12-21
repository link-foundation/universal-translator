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
  const body = runtime[language][operations[id]].replaceAll('@NAME@', fn);
  helpers.set(
    fn,
    `${comment} Universal Translator ${family} operation: ${fn}\n${body}`
  );
  return fn;
}

export const escaped = (id) =>
  id.replace(/\P{ASCII}/gu, (c) => `_u${c.codePointAt(0).toString(16)}_`);

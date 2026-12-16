import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { createTranslator } from '../../js/src/index.js';

const sql = `SELECT 'it''s café 🌍 | C:\\tmp';
SELECT 'a	b
c';
SELECT '';
`;
const javascript = `console.log("it's café 🌍 | C:\\\\tmp");
console.log("a\\tb\\nc");
console.log("");
`;
const translator = createTranslator();
const expected = "it's café 🌍 | C:\\tmp\na\tb\nc\n\n";

for (const [source, from, to] of [
  [sql, 'sql', 'javascript'],
  [javascript, 'javascript', 'sql'],
]) {
  assert.equal(observeProgram(source, from, {}).stdout, expected, from);
  const generated = translator.translate(source, from, to);
  assert.equal(observeProgram(generated, to, {}).stdout, expected, to);
}
console.log(
  'SQLite and JavaScript preserve quotes, path separators, Unicode and literal line breaks'
);

const stream = `CREATE TEMP TABLE lines AS SELECT ut_read_line() AS first;
SELECT ut_scalar_length(first), ut_utf16_length(first), hex(ut_scalar_at(first, 1)),
       ut_compare(first, '😀'), ut_compare(first, '😀a') FROM lines;
SELECT hex(ut_read_line());
SELECT length(ut_read_line());
`;
assert.equal(
  observeProgram(stream, 'sql', { input: '😀\0z\r\nx\ry\r' }).stdout,
  '3|4|00|1|-1\n780D790D\n0\n'
);
assert.throws(
  () =>
    observeProgram("SELECT 'ut_read_line()'; -- ut_emit(42)", 'sql', {
      input: 'unused',
    }),
  /do not accept process input/u
);
console.log(
  'SQLite reads standard input independently of SQL and counts embedded zero'
);

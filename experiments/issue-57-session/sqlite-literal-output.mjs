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

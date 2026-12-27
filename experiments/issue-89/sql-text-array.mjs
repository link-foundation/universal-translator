// Compare indexed text and formatting on native SQLite and the lifted program.
import assert from 'node:assert/strict';
import { createTranslator } from '../../js/src/index.js';
import { lowerSqlOutput } from '../../js/src/meta/sql-values.js';
import { planIntegerFlow } from '../../js/src/meta/sqlite-flow.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
const translator = createTranslator();
const source = `const words = ["it's", "100%", "😀", ""];
for (let i = 0; i < words.length; i++) {
  console.log(words[i]);
  console.log(\`[\${words[i]}]\`);
}`;
const lowered = lowerSqlOutput(translator.toMeta(source, 'javascript'), 'sql');
if (process.env.UT_SQL_TRACE) {
  console.error(JSON.stringify(lowered.main));
}
assert.ok(
  planIntegerFlow(lowered, {
    onRejection(e) {
      throw e;
    },
  })
);
const sql = translator.translate(source, 'javascript', 'sql');
const lifted = translator.translate(sql, 'sql', 'javascript');
const runs = [{ stdout: "it's\n[it's]\n100%\n[100%]\n😀\n[😀]\n\n[]\n" }];
for (const [language, program] of [
  ['sql', sql],
  ['javascript', lifted],
]) {
  assertBehavior(observeProgram, program, language, runs);
  console.log(language, 'OK');
}

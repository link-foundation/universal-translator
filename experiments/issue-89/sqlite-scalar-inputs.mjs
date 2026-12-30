// Compare native SQLite and readback for scalar operations on closed calls.
import { readFileSync } from 'node:fs';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { boundedGrowth } from '../../js/src/formal/c-array-growth.js';
import { lowerSqlOutput } from '../../js/src/meta/sql-values.js';
import { planStream } from '../../js/src/meta/sqlite-stream.js';
import { planIntegerFlow } from '../../js/src/meta/sqlite-flow.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
const translator = createTranslator();
const inputs = process.argv.slice(2);
for (const id of inputs.length
  ? inputs
  : [6120, 6990, 7241, 7293, 9670, 9740, 11937, 13641, 14323, 14340]) {
  const { source, runs } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
      'utf8'
    )
  );
  for (const from of ['javascript', 'rust']) {
    const input =
      from === 'javascript'
        ? source
        : translator.translate(source, 'javascript', from);
    try {
      // The public pipeline also adapts identifiers before planning. An
      // unadapted tree can fail here even when the translation is valid.
      if (process.env.UT_SQL_TRACE) {
        const program = translator.toMeta(input, from);
        const lowered = lowerSqlOutput(
          boundedGrowth(program, false),
          'sql',
          (error) => console.error(id, error.stack)
        );
        console.error(JSON.stringify(program.functions));
        console.error(JSON.stringify(program.main.statements.slice(0, 2)));
        console.error(JSON.stringify(lowered.main));
        if (!planStream(lowered)) {
          planIntegerFlow(lowered, {
            onRejection(e) {
              console.error(id, e.stack);
            },
          });
        }
      }
      const result = checkEquivalence(translator, {
        source: input,
        from,
        to: 'sql',
      });
      const { translation, equivalent } = result;
      if (!equivalent) {
        console.error(
          JSON.stringify({ ...result, translation: undefined }).slice(0, 800)
        );
        throw new Error('SQLite failed readback');
      }
      assertBehavior(observeProgram, translation, 'sql', runs);
      assertBehavior(
        observeProgram,
        translator.translate(translation, 'sql', 'javascript'),
        'javascript',
        runs
      );
      console.log(id, from, 'OK');
    } catch (e) {
      console.error(id, from, e.stack);
      process.exitCode = 1;
    }
  }
}

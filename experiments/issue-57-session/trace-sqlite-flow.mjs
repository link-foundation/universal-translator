// Distinguish an unsupported operation from a rejected finite-state bound.
// Use ROSETTA_VERBOSE=1 to include the rejecting reader or planner.
import { readFile } from 'node:fs/promises';
import { createTranslator } from '../../js/src/index.js';
import { lowerSqlOutput } from '../../js/src/meta/sql-values.js';
import { planIntegerFlow } from '../../js/src/meta/sqlite-flow.js';

const translator = createTranslator();
const verbose = process.env.ROSETTA_VERBOSE === '1';
for (const id of process.argv.slice(2)) {
  if (!/^\d+$/u.test(id)) {
    throw new Error('Expected Rosetta page numbers');
  }
  const fixture = new URL(`../../examples/rosetta/${id}.json`, import.meta.url);
  const { source, sources } = JSON.parse(await readFile(fixture, 'utf8'));
  for (const [from, text] of [
    ['javascript', source],
    ['sql', sources.sql],
  ]) {
    const onRejection = (error) =>
      console.error(id, from, verbose ? error.stack : error.message);
    try {
      const meta = translator.toMeta(text, from);
      const lowered = lowerSqlOutput(meta, 'sql');
      const plan = planIntegerFlow(lowered, { onRejection });
      console.log(
        JSON.stringify({
          id,
          from,
          functions: lowered.functions.length,
          statements: plan?.steps.length,
          accepted: !!plan,
        })
      );
      if (!plan) {
        process.exitCode = 1;
      }
    } catch (error) {
      onRejection(error);
      process.exitCode = 1;
    }
  }
}

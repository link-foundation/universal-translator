// Scan independent controlled SQL programs. No recipe is promoted merely
// because it rendered. Check the lifted program and the native script.
import { readFileSync } from 'node:fs';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  checkedTranslation,
  javascriptEngine,
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
const engine = javascriptEngine(),
  observer = fixtureObserver();
const base = new URL('../../examples/rosetta/', import.meta.url);
const requested = new Set(process.argv.slice(2).map(Number));
for (const record of readFileSync(
  new URL('priority/controlled.jsonl', base),
  'utf8'
)
  .trim()
  .split('\n')) {
  const { pageid, rows } = JSON.parse(record);
  if (requested.size && !requested.has(pageid)) {
    continue;
  }
  let phase = 'render';
  try {
    const sql = sqlSource(rows);
    phase = 'translate';
    const js = checkedTranslation(engine, sql, 'sql', 'javascript');
    if (process.env.UT_TRANSLATION_ONLY === '1') {
      console.log(pageid, 'translated', sql.length);
      continue;
    }
    phase = 'js';
    const { runs } = JSON.parse(
      readFileSync(new URL(`${pageid}.json`, base), 'utf8')
    );
    assertBehavior(observer, js, 'javascript', runs);
    phase = 'sqlite';
    assertBehavior(observeProgram, sql, 'sql', runs);
    console.log(pageid, 'OK', sql.length);
  } catch (e) {
    if (process.env.UT_SQL_TRACE && !e.cause) {
      console.error(pageid, phase, e.stack.split('\n').slice(0, 9).join('\n'));
    }
    if (process.env.UT_SQL_TRACE && e.cause) {
      const cause = e.cause;
      console.log(
        pageid,
        'reject',
        cause.message,
        cause.stack
          .split('\n')
          .filter(
            (x) =>
              x.includes('sqlite-flow.js') &&
              !x.includes('requireFlow') &&
              !x.includes('at fail')
          )
          .slice(0, 2)
          .map((x) => x.split('sqlite-flow.js:').at(-1))
          .join(' ')
      );
    } else {
      console.log(
        pageid,
        phase,
        String(e.message).split('\n')[0].slice(0, 180)
      );
    }
  }
}

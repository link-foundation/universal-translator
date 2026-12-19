import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const sql = await readFile(
  new URL('../../examples/rosetta/loops-for/triangle.sql', import.meta.url),
  'utf8'
);
const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}

for (const { label, start, position, limit, value, stdout } of [
  {
    label: 'empty outer range',
    start: 6,
    position: 0,
    limit: 'width',
    value: '*',
    stdout: '',
  },
  {
    label: 'blank rows followed by ordered Unicode rows',
    start: 1,
    position: 3,
    limit: 'width',
    value: "'🌍",
    stdout: "\n\n\n'🌍\n'🌍'🌍\n",
  },
  {
    label: 'constant inner bound and duplicate rows',
    start: 1,
    position: 0,
    limit: '2',
    value: "it's",
    stdout: "it'sit's\n".repeat(5),
  },
]) {
  const independent = sql
    .replace('SELECT 1 WHERE 1 < 6', `SELECT ${start} WHERE ${start} < 6`)
    .replace("SELECT width, 0, ''", `SELECT width, ${position}, ''`)
    .replace('position < width', `position < ${limit}`)
    .replace('position >= width', `position >= ${limit}`)
    .replace("'*'", `'${value.replaceAll("'", "''")}'`);
  const test = {
    source: `for (let width = ${start}; width < 6; width++) {
      for (let position = ${position}; position < ${limit}; position++) {
        process.stdout.write(${JSON.stringify(value)});
      }
      console.log('');
    }`,
    sources: { sql: independent },
    runs: [{ stdout }],
  };
  assertBehavior(observeProgram, independent, 'sql', test.runs);
  for (const engine of engines) {
    verifyPair(test, 'sql', engine);
    verifySource(test, 'sql', engine);
    console.log(`${engine.name} verifies SQLite output for ${label}`);
  }
}

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const source = `for (let index = 0; index <= 8; index++) {
  if (index % 4 === 0) {
    console.log(index);
    continue;
  }
  process.stdout.write(String(index) + " '🌍' ");
}
`;
const fixture = readFileSync(
  new URL('../../examples/rosetta/loops-continue/list.sql', import.meta.url),
  'utf8'
);
const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];

for (const engine of engines) {
  verifyPair(
    {
      source,
      runs: [{ stdout: "0\n1 '🌍' 2 '🌍' 3 '🌍' 4\n5 '🌍' 6 '🌍' 7 '🌍' 8\n" }],
    },
    'sql',
    engine
  );
  verifyPair(
    {
      source: source.replace('index = 0', 'index = 3'),
      runs: [{ stdout: "3 '🌍' 4\n5 '🌍' 6 '🌍' 7 '🌍' 8\n" }],
    },
    'sql',
    engine
  );

  for (const invalid of [
    source.replace('<= 8', '< 8'),
    source.replace(" '🌍' ", '\\u0007'),
    source.replace('<= 8', '<= 4000').replace('% 4', '% 2000'),
  ]) {
    assert.throws(() => engine.translate(invalid, 'javascript', 'sql'));
  }
  for (const invalid of [
    fixture.replaceAll(' < 11', ' < 10'),
    fixture.replace('term + 4', 'term + 3'),
    fixture.replace('ORDER BY term\n', 'ORDER BY term DESC\n'),
    fixture.replace('term % 5', 'term % 3'),
    fixture.replaceAll(' < 11', ' < 24001'),
  ]) {
    assert.throws(() => engine.translate(invalid, 'sql', 'javascript'));
  }
  console.log(
    `PASS ${engine.name} bounded SQLite line grouping and exact flushes`
  );
}

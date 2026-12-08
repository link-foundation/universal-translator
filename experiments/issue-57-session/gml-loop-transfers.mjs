import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = `const utLine0 = "done";
for (let index = 3; index <= 12; index++) {
  if (index % 4 === 0) {
    console.log(index);
    continue;
  }
  process.stdout.write(String(index) + ": ");
}
console.log(utLine0);
`;
const fixture = readFileSync(
  new URL('../../examples/rosetta/loops-continue/list.gml', import.meta.url),
  'utf8'
);
const expected = '3: 4\n5: 6: 7: 8\n9: 10: 11: 12\ndone\n';
const stdout = (program, language) =>
  observeProgram(program, language, {}).stdout;
const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
assert.equal(stdout(source, 'javascript'), expected);

for (const engine of engines) {
  const generated = engine.translate(source, 'javascript', 'gml');
  engine.assertMeaning(source, generated, 'javascript', 'gml');
  assert.equal(stdout(generated, 'gml'), expected);
  assert.throws(
    () =>
      engine.translate(source.replace('<= 12', '< 12'), 'javascript', 'gml'),
    /writes whole lines only/u
  );
  assert.throws(
    () =>
      engine.translate(source.replace('": "', '": \\n"'), 'javascript', 'gml'),
    /writes whole lines only/u
  );
  console.log(`PASS ${engine.name} GameMaker flush range and fresh buffer`);

  const truncated = fixture.replace('index < 11', 'index < 10');
  const incomplete = engine.translate(truncated, 'gml', 'javascript');
  assert.equal(stdout(truncated, 'gml'), '1, 2, 3, 4, 5\n');
  assert.equal(stdout(incomplete, 'javascript'), '1, 2, 3, 4, 5\n');

  const observable = `${fixture}show_debug_message(row);\n`;
  const restored = engine.translate(observable, 'gml', 'javascript');
  engine.assertMeaning(observable, restored, 'gml', 'javascript');
  assert.equal(stdout(observable, 'gml'), '1, 2, 3, 4, 5\n6, 7, 8, 9, 10\n\n');
  assert.equal(stdout(restored, 'javascript'), stdout(observable, 'gml'));
  console.log(`PASS ${engine.name} GameMaker visible buffer survives lifting`);

  const stops = `var index = 0;
while (index < 8) {
    index = index + 1;
    if (index == 3) {
        continue;
    }
    if (index == 6) {
        break;
    }
    show_debug_message(index);
}
`;
  const translated = engine.translate(stops, 'gml', 'javascript');
  engine.assertMeaning(stops, translated, 'gml', 'javascript');
  assert.equal(stdout(stops, 'gml'), '1\n2\n4\n5\n');
  assert.equal(stdout(translated, 'javascript'), '1\n2\n4\n5\n');
  console.log(`PASS ${engine.name} GameMaker while restart and exit`);
}

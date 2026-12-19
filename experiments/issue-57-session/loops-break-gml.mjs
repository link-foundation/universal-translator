import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'gml';
const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw_until_ten.gml',
    import.meta.url
  ),
  'utf8'
);
assert.equal(source, task.sources[target]);
const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  [target],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS OpenGML native replay and recursive read-back');

const prelude = source.slice(0, source.indexOf('while (true)'));
const observe = (body, fixture = {}) =>
  observeProgram(prelude + body, target, fixture).stdout;
assert.equal(
  observe(`show_debug_message(ut_random_below2(1));
for (var sample = 0; sample < 8; sample++) {
    var draw = ut_random_below2(2147483647);
    if (draw >= 0 && draw < 2147483647 && floor(draw) == draw) {
        show_debug_message("in range");
    }
}
`),
  `0\n${'in range\n'.repeat(8)}`
);
for (const bound of ['0', '1.5', '2147483648']) {
  assert.throws(
    () => observe(`ut_random_below2(${bound});\n`),
    /invalid bounded random draw/u
  );
}
assert.equal(
  observe(
    `var draw = ut_random_below2(2147483647);
if (draw == 2147483646) show_debug_message("exact");
`,
    { randomDraws: { bound: 2_147_483_647, values: [2_147_483_646] } }
  ),
  'exact\n'
);
console.log('PASS OpenGML stock draws, invalid bounds, and full-width replay');

const randomDraws = { bound: 20, values: [10] };
assert.throws(
  () => observe('ut_random_below2(19);\n', { randomDraws }),
  /bound differs/u
);
assert.throws(
  () =>
    observe('ut_random_below2(20);\nut_random_below2(20);\n', { randomDraws }),
  /fixture exhaustion/u
);
assert.throws(
  () =>
    observeProgram(source, target, {
      randomDraws: { ...randomDraws, values: [10, 0] },
    }),
  /unused random draws/u
);
console.log('PASS OpenGML rejects unsupported, excess, and unused draws');

const control = `function draw() { return Math.floor(Math.random() * 20); }
let copies = 0;
while (draw() === 9) {
  copies = copies + 1;
}
if (copies > 0 && draw() === 10) {
  console.log(100);
}
if (copies > 0 || draw() === 10) {
  console.log(copies);
}
console.log(draw());
`;
const forged = source.replace('irandom(limit - 1)', 'irandom(limit)');
assert.notEqual(forged, source);
for (const engine of engines) {
  const generated = engine.translate(control, 'javascript', target);
  engine.assertMeaning(generated, control, target);
  for (const [values, expected] of [
    [[0, 10, 19], '0\n19\n'],
    [[9, 9, 0, 10, 19], '100\n2\n19\n'],
  ]) {
    assert.equal(
      observeProgram(generated, target, { randomDraws: { bound: 20, values } })
        .stdout,
      expected
    );
  }
  const canonical = engine.translate(source, target, 'javascript');
  assert.throws(() => engine.assertMeaning(forged, canonical, target));
  console.log(
    `PASS ${engine.name} verifies OpenGML loop tests, short-circuit draws, and helper identity`
  );
}

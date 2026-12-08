import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'rocq';
const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw_until_ten.v',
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
console.log('PASS Rocq native replay and recursive read-back');

const rocq = (body) => `Load rocq_runtime.
Load common_library_io.
Definition main (_ : unit) : Action unit unit := (
  ${body}
  pure tt).
Extraction "extracted.ml" main.
`;
const draw = (bound) =>
  `sample <- HostIO.random_below ${bound} ;;\n  print_line (show sample) ;;`;
const observe = (body, fixture = {}) =>
  observeProgram(rocq(body), target, fixture).stdout;
assert.equal(observe(draw('1')), '0\n');
assert.equal(
  observe(draw('2147483647'), {
    randomDraws: { bound: 2_147_483_647, values: [2_147_483_646] },
  }),
  '2147483646\n'
);
for (const bound of ['0', '(-1)', '2147483648', '9223372036854775809']) {
  assert.throws(() => observe(draw(bound)), /invalid bounded random draw/u);
}
console.log('PASS Rocq stock draws, invalid bounds, and full-width replay');

const randomDraws = { bound: 20, values: [10] };
assert.throws(() => observe(draw('19'), { randomDraws }), /bound differs/u);
assert.throws(
  () => observe(`${draw('20')} ${draw('20')}`, { randomDraws }),
  /fixture exhaustion/u
);
assert.throws(
  () => observe('pure tt ;;', { randomDraws }),
  /unused random draws/u
);
console.log('PASS Rocq rejects wrong bounds, extra draws, and unused draws');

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
const nestedBreak = `function stopAt(limit) {
  let total = 0;
  let rounds = 0;
  while (total < 4) {
    total = total + 1;
    while (true) {
      rounds = rounds + 1;
      if (total === limit) { return rounds + total; }
      break;
    }
    if (total === 3) { break; }
  }
  return rounds * 10 + total;
}
console.log(stopAt(2));
console.log(stopAt(4));
`;
const fillArray = `const values = new Array(Math.floor(Math.random() * 20)).fill(Math.floor(Math.random() * 20));
console.log(values.length);
console.log(values[0]);
`;
const boundValue = rocq(`sample <- HostIO.random_below 20 ;;
  print_line (show (sample + sample)) ;;`);
assert.equal(
  observeProgram(boundValue, target, { randomDraws }).stdout,
  '20\n'
);
const first = 'ut_io_value_1 <- HostIO.random_below 20 ;;';
const second = 'ut_io_value_2 <- HostIO.random_below 20 ;;';
const invalidBinds = [
  rocq(`${first} print_line (show (ut_io_value_1 + ut_io_value_1)) ;;`),
  rocq(`${first} print_line (show 17) ;;`),
  rocq(
    `${first} ${second} print_line (show (ut_io_value_2 - ut_io_value_1)) ;;`
  ),
  rocq(
    `${first} (if true then print_line (show ut_io_value_1) else pure tt) ;;`
  ),
  boundValue.replace('Load common_library_io.', ''),
  source.replace('HostIO.break_loop tt', 'HostIO.break_loop chosen'),
];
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
  const exits = engine.translate(nestedBreak, 'javascript', target);
  engine.assertMeaning(exits, nestedBreak, target);
  assert.equal(observeProgram(exits, target, {}).stdout, '4\n33\n');
  const array = engine.translate(fillArray, 'javascript', target);
  engine.assertMeaning(array, fillArray, target);
  assert.equal(
    observeProgram(array, target, {
      randomDraws: { bound: 20, values: [2, 19] },
    }).stdout,
    '2\n19\n'
  );
  const readBack = engine.translate(boundValue, target, 'javascript');
  assert.equal(
    observeProgram(readBack, 'javascript', { randomDraws }).stdout,
    '20\n'
  );
  for (const invalid of invalidBinds) {
    assert.throws(() => engine.translate(invalid, target, 'javascript'));
  }
  console.log(
    `PASS ${engine.name} verifies Rocq draw order and nested loop exits`
  );
}

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const programs = {
  perl: {
    file: 'loop.pl',
    exit: 'exit 0;\n',
    sample: 'for (1..8) { print ut_random_below2(20), "\\n"; }\n',
    arguments: 'print join("|", @ARGV), "\\n"; print int(rand(20)), "\\n";',
    invalidDraw: 'eval { rand(19) }; print int(rand(20)), "\\n";',
    exhausted: 'print int(rand(20)), "\\n"; eval { rand(20) };',
    loop: 'while (1)',
    forged: (source) => source.replace('rand($_[0])', 'rand(19)'),
  },
  r: {
    file: 'loop.R',
    exit: 'quit(save = "no", status = 0L)\n',
    sample: 'for (i in 1:8) cat(ut_random_below2(20L), "\\n", sep="")\n',
    arguments:
      'cat(paste(base::commandArgs(TRUE), collapse = "|"), "\\n", sep=""); print(sample.int(20L, 1L) - 1L)',
    invalidDraw:
      'tryCatch(sample.int(19L, 1L), error = function(e) NULL); print(sample.int(20L, 1L) - 1L)',
    exhausted:
      'print(sample.int(20L, 1L) - 1L); tryCatch(sample.int(20L, 1L), error = function(e) NULL)',
    loop: 'while (TRUE)',
    forged: (source) => source.replace('sample.int(limit,', 'sample.int(19L,'),
  },
};

const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  Object.keys(programs),
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));

for (const [target, program] of Object.entries(programs)) {
  const { file, exit, sample, loop, forged } = program;
  const source = readFileSync(
    new URL(`../../examples/rosetta/loops-break/${file}`, import.meta.url),
    'utf8'
  );
  assert.equal(source, task.sources[target]);
  for (const { bound, values, error } of [
    { bound: 19, values: [10], error: /bound differs/u },
    { bound: 20, values: [0], error: /fixture exhaustion/u },
    { bound: 20, values: [10, 0], error: /unused random draws/u },
  ]) {
    assert.throws(
      () => observeProgram(source, target, { randomDraws: { bound, values } }),
      error
    );
  }
  assert.throws(
    () =>
      observeProgram(exit, target, { randomDraws: task.runs[0].randomDraws }),
    /unused random draws/u
  );
  const { randomDraws } = task.runs[0];
  assert.match(
    observeProgram(program.arguments, target, {
      args: ['one', 'two'],
      randomDraws,
    }).stdout,
    /^one\|two\n/u
  );
  assert.throws(
    () => observeProgram(program.invalidDraw, target, { randomDraws }),
    /bound differs/u
  );
  assert.throws(
    () => observeProgram(program.exhausted, target, { randomDraws }),
    /fixture exhaustion/u
  );
  const { stdout } = observeProgram(
    source.slice(0, source.indexOf(loop)) + sample,
    target,
    {}
  );
  const draws = stdout.trim().split('\n').map(Number);
  assert.equal(draws.length, 8);
  assert.ok(
    draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
  );
  for (const engine of engines) {
    const expected = engine.translate(source, target, 'javascript');
    assert.throws(() => engine.assertMeaning(forged(source), expected, target));
  }
  console.log(`PASS ${target} native replay, read-back and rejection cases`);
}

for (const engine of engines) {
  const perl =
    'while (0) { print 42, "\\n"; }\n' +
    'while (1) { if (1) { print 1, "\\n"; } print 0, "\\n"; last; }\n';
  const javascript = `while (false) { console.log(42); }
while (true) { if (true) { console.log(1); } console.log(0); break; }
`;
  engine.assertMeaning(perl, javascript, 'perl');
}
console.log('PASS Perl reads literal guards as booleans and preserves numbers');

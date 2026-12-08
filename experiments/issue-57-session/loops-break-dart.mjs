import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('../../examples/rosetta/loops-break/main.dart', import.meta.url),
  'utf8'
);
assert.equal(source, task.sources.dart);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  ['dart'],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Dart native execution and recursive read-back');

for (const { bound, values, error } of [
  { bound: 19, values: [10], error: /bound differs/u },
  { bound: 20, values: [0], error: /fixture exhaustion/u },
  { bound: 20, values: [10, 0], error: /unused random draws/u },
]) {
  assert.throws(
    () => observeProgram(source, 'dart', { randomDraws: { bound, values } }),
    error
  );
}
const { randomDraws } = task.runs[0];
assert.throws(
  () =>
    observeProgram("import 'dart:io';\nvoid main() { exit(0); }\n", 'dart', {
      randomDraws,
    }),
  /unused random draws/u
);
const helper = source.slice(0, source.indexOf('void main()'));
assert.equal(
  observeProgram(
    `import 'dart:io';
${helper}Future<void> main(List<String> arguments) async {
    await Future<void>.delayed(Duration.zero);
    print(Platform.script.pathSegments.last);
    print(arguments.single);
    print(ut_random_below2(20));
}
`,
    'dart',
    { args: ['--original argument'], randomDraws }
  ).stdout,
  'program.dart\n--original argument\n10\n'
);
for (const { limits, error } of [
  { limits: '19, 20', error: /bound differs/u },
  { limits: '20, 20', error: /fixture exhaustion/u },
]) {
  assert.throws(
    () =>
      observeProgram(
        `${helper}void main() {
    for (final limit in [${limits}]) {
        try {
            print(ut_random_below2(limit));
        } on StateError {}
    }
}
`,
        'dart',
        { randomDraws }
      ),
    error
  );
}
const sample = `${helper}void main() {
    for (int i = 0; i < 8; i++) {
        print(ut_random_below2(20));
    }
}
`;
const draws = observeProgram(sample, 'dart', {})
  .stdout.trim()
  .split('\n')
  .map(Number);
assert.equal(draws.length, 8);
assert.ok(
  draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
);
console.log(
  'PASS Dart validates tape consumption, arguments and default bounds'
);

const forged = source.replace('.Random().nextInt', '.Random().nextBool');
for (const engine of engines) {
  const expected = engine.translate(source, 'dart', 'javascript');
  assert.throws(() => engine.assertMeaning(forged, expected, 'dart'));
  console.log(`PASS ${engine.name} rejects a modified Dart draw binding`);
}

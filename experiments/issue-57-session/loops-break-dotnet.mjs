import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const targets = ['csharp', 'csharp@5', 'vb'];
const sourceFile = (name) =>
  readFileSync(
    new URL(`../../examples/rosetta/loops-break/${name}`, import.meta.url),
    'utf8'
  );
const programs = {
  csharp: {
    source: sourceFile('Program.cs'),
    entry: '    public static void Main()',
    noCall:
      'class Program { static void Main() { System.Console.WriteLine(10); System.Environment.Exit(0); } }',
    defaults: `    public static void Main() {
        for (int i = 0; i < 8; i++) System.Console.WriteLine(ut_random_below2(20));
    }
}
`,
    callee: 'Next(limit)',
  },
  vb: {
    source: sourceFile('Program.vb'),
    entry: '    Sub Main()',
    noCall: `Module Program
    Sub Main()
        System.Console.WriteLine(10)
        System.Environment.Exit(0)
    End Sub
End Module
`,
    defaults: `    Sub Main()
        For i As Integer = 0 To 7
            System.Console.WriteLine(ut_random_below2(20))
        Next
    End Sub
End Module
`,
    callee: 'Next(Global.System.Convert.ToInt32(limit))',
  },
};
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  targets,
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log(
  `PASS ${engines.map(({ name }) => name).join(' and ')} native execution and recursive read-back for C#, C# 5 and Visual Basic`
);

for (const target of targets) {
  const [id] = target.split('@');
  const { source, noCall, defaults, entry, callee } = programs[id];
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
      observeProgram(noCall, target, {
        randomDraws: task.runs[0].randomDraws,
      }),
    /unused random draws/u
  );
  const helper = source.slice(0, source.indexOf(entry));
  const { stdout } = observeProgram(helper + defaults, target, {});
  const draws = stdout.trim().split('\n').map(Number);
  assert.equal(draws.length, 8);
  assert.ok(
    draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
  );
  console.log(`PASS ${target} validates native replay and default bounds`);

  const forged = source.replace(callee, 'Next(19)');
  for (const engine of engines) {
    const original = engine.translate(source, target, 'javascript');
    assert.throws(() => engine.assertMeaning(forged, original, target));
    console.log(
      `PASS ${engine.name} does not accept a modified ${target} draw helper as equivalent`
    );
  }
}

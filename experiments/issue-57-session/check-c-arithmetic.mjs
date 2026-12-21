// Reproduce intermediate overflow in a finite, reviewed integer contract.
// bun experiments/issue-57-session/check-c-arithmetic.mjs 10496
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const args = process.argv.slice(2);
const engines = [javascriptEngine()];
if (args.at(-2) === '--rust') {
  engines.push(rustEngine(args.pop()));
  args.pop();
}
const directory = mkdtempSync(join(tmpdir(), 'rosetta-int-'));
try {
  const program = join(directory, 'program');
  for (const id of args) {
    assert.match(id, /^\d+$/u);
    const fixture = new URL(
      `../../examples/rosetta/${id}.json`,
      import.meta.url
    );
    const { source, sources, runs, scope } = JSON.parse(
      readFileSync(fixture, 'utf8')
    );
    assert.equal(runs.length, 1);
    for (const [label, input] of [
      ...(scope === 'priority' ? [] : [['independent', sources.c]]),
      ...engines.map((engine) => [
        engine.name,
        checkedTranslation(engine, source, 'javascript', 'c'),
      ]),
    ]) {
      console.log(id, label);
      execFileSync(
        'cc',
        [
          '-std=c11',
          '-Wall',
          '-Werror',
          '-fsanitize=undefined',
          '-fno-sanitize-recover=all',
          '-x',
          'c',
          '-',
          '-o',
          program,
          '-lm',
        ],
        { input }
      );
      const output = execFileSync(program, [], {
        encoding: 'utf8',
        input: runs[0].stdin ?? '',
      });
      assert.equal(output, runs[0].stdout);
      console.log(output.trim());
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}

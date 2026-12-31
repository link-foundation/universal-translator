import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import task from '../../examples/rosetta/9984.json' with { type: 'json' };

const t = createTranslator();
const dir = mkdtempSync(join(tmpdir(), 'objc-argv-'));
try {
  for (const [from, source] of Object.entries({
    javascript: task.source,
    ...task.sources,
  })) {
    const code = t.translate(source, from, 'objc');
    if (from === 'javascript') {
      console.log(code);
    }
    const report = checkEquivalence(t, { source, from, to: 'objc' });
    assert.equal(
      report.equivalent,
      true,
      JSON.stringify(report.differences.slice(0, 2))
    );
    const out = join(dir, 'selection');
    execFileSync(
      'clang',
      [
        '-x',
        'objective-c',
        '-Icommon-library',
        '-idirafter',
        execFileSync('gcc', ['-print-file-name=include'], {
          encoding: 'utf8',
        }).trim(),
        '-Werror',
        '-o',
        out,
        '-',
      ],
      { input: code }
    );
    for (const run of task.runs) {
      assert.equal(
        execFileSync(out, run.args, { encoding: 'utf8' }),
        run.stdout
      );
    }
    console.log('9984', from, 'objc read back and executed', task.runs.length);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

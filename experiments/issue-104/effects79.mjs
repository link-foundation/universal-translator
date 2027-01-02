// Run only the generated, finite zeroFirst example from the archived report.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createTranslator } from '../../js/src/index.js';

const path = new URL(
  '../../dev/log/issues/104/pulls/105/history/threads.jsonl.gz',
  import.meta.url
);
const report = gunzipSync(readFileSync(path))
  .toString()
  .trimEnd()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find(({ number }) => number === 79);
const [, main, , bad, , , , module, , , , mutation] = report.body.split('```');
const t = createTranslator();
const script = t.translate(main, 'python', 'javascript');
assert.ok(script.includes('function main()'));
assert.equal(script.match(/main\(\);/gu)?.length, 1);
const recovered = t.translate(bad, 'python', 'javascript');
assert.ok(recovered.includes('if (a === b)'));
assert.equal(recovered.match(/console\.log\(/gu)?.length, 2);
const maps = t.translate(module, 'rust', 'javascript');
assert.equal(maps.match(/new Map\(\)/gu)?.length, 2);
assert.ok(maps.includes('import { greet } from "./helper.js";'));
assert.ok(maps.includes('map.set("key", "value");'));
console.log(
  'Definition, call, comparison, print calls, maps and import checked.'
);

const directory = mkdtempSync(join(tmpdir(), 'effects79-'));
try {
  const binary = join(directory, 'mutation');
  for (const mode of ['context-dependent', 'same-effect']) {
    const input = t.translate(mutation, 'javascript', 'rust', { mode });
    assert.ok(input.includes('zero_first(&mut values);'));
    assert.ok(!input.includes('.clone()'));
    execFileSync(
      'bash',
      [
        '-c',
        'ulimit -s 4096 && ulimit -v 1048576 && exec rustc --edition 2024 -C debuginfo=0 -C codegen-units=1 -o "$1" -',
        'bash',
        binary,
      ],
      { input }
    );
    const actual = execFileSync(
      'bash',
      ['-c', 'ulimit -s 4096 && ulimit -v 65536 && exec "$1"', 'bash', binary],
      { encoding: 'utf8' }
    );
    assert.equal(actual, 'first = 0\n');
    console.log(mode, actual.trim());
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}

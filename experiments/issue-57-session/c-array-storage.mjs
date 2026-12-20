// Exercise the original million-element recurrence under an 8 MiB stack,
// then verify that the byte writer excludes the padding of empty buffers.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const [, , input, binary] = process.argv;
const fixture = JSON.parse(gunzipSync(readFileSync(input)));
const engines = [javascriptEngine()];
if (binary) {
  engines.push(rustEngine(binary));
}
const cwd = mkdtempSync(join(tmpdir(), 'ut-local-arrays-'));
function run(engine, source, target) {
  const output = checkedTranslation(engine, source, 'javascript', target);
  const extension = target === 'c' ? 'c' : 'm';
  const file = `sample.${extension}`;
  writeFileSync(join(cwd, file), output);
  execFileSync(
    target === 'c' ? 'cc' : 'clang',
    [
      '-std=c11',
      '-Wall',
      '-Werror',
      '-I',
      resolve('common-library'),
      file,
      '-o',
      'sample',
      '-lm',
    ],
    { cwd }
  );
  return execFileSync(
    'sh',
    ['-ec', 'ulimit -c 0; ulimit -s 8192; ulimit -v 131072; exec ./sample'],
    { cwd, encoding: 'utf8' }
  );
}

try {
  for (const engine of engines) {
    console.log(engine.name);
    for (const target of ['c', 'objc']) {
      for (const length of ['0', 'n', 'n - 2']) {
        const expected = length === 'n' ? [65, 65] : [];
        const source = `import {writeFileBytes} from "./common-library.mjs";
${length === '0' ? '' : 'const n = 2;'}
const bytes = new Array(${length}).fill(65);
writeFileBytes("out", bytes);`;
        run(engine, source, target);
        const bytes = [...readFileSync(join(cwd, 'out'))];
        console.log(target, length, 'bytes', bytes.length);
        assert.deepEqual(bytes, expected);
      }
      const result = run(engine, fixture.source, target);
      assert.equal(result, fixture.runs[0].stdout);
      console.log(target, '3967, 1048577 elements, exact stdout');
    }
  }
} finally {
  rmSync(cwd, { force: true, recursive: true });
}

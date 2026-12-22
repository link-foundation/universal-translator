// Probe Bun's discovery order with measured timings and no test path filters.
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const cwd = mkdtempSync(join(tmpdir(), 'ut-timings-'));
const order = join(cwd, 'order');
try {
  function run(...args) {
    writeFileSync(order, '');
    execFileSync(
      'bun',
      ['test', '--parallel=2', '--parallel-delay=0', ...args],
      { cwd, stdio: 'pipe' }
    );
    return readFileSync(order, 'utf8').trim().split('\n');
  }
  mkdirSync(join(cwd, 'js/tests'), { recursive: true });
  for (let i = 0; i < 10; i++) {
    writeFileSync(
      join(cwd, `js/tests/case${i}.test.js`),
      `
      import { test } from 'bun:test';
      import { appendFileSync } from 'node:fs';
      test('case ${i}',async () => {
        appendFileSync('order',import.meta.file+'\\n');
        await Bun.sleep(import.meta.file === process.env.LONG_TEST ? 150 : 10);
      });`
    );
  }
  console.log(
    'Bun',
    execFileSync('bun', ['--version'], { encoding: 'utf8' }).trim()
  );
  const initial = run('--no-isolate');
  const last = initial.at(-1);
  process.env.LONG_TEST = last;
  console.log('initial', initial.join(', '), 'slowest', last);
  run('--no-isolate', '--timings=timings.json', '--update-timings');
  console.log(readFileSync(join(cwd, 'timings.json'), 'utf8'));
  const { files } = JSON.parse(readFileSync(join(cwd, 'timings.json'), 'utf8'));
  for (const count of [1, 2, 4, 8, 10]) {
    writeFileSync(
      join(cwd, 'timings.json'),
      JSON.stringify({
        version: 1,
        files: Object.fromEntries(Object.entries(files).slice(0, count)),
      })
    );
    const flags = ['--no-isolate'];
    const observed = run(...flags, '--timings=timings.json');
    console.log(
      count,
      'known',
      observed.join(', '),
      'slowest position',
      observed.indexOf(last) + 1
    );
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}

// Keep each independent Nim source in its own module and run one page per
// process. An environment selector leaves the program's arguments intact.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';
import { checkBatches, checkNativeBatch } from './typed-batches.mjs';

function moduleSource(source, pageid) {
  const lines = source.trimEnd().split('\n');
  return [
    'from std/os import getEnv',
    ...lines.filter((line) => line.startsWith('import ')),
    `if getEnv("UT_PAGE_ID") == "${pageid}":`,
    ...lines
      .filter((line) => !line.startsWith('import '))
      .map((line) => `  ${line}`),
    '',
  ].join('\n');
}

const cwd = mkdtempSync(join(tmpdir(), 'ut-nim-'));
let verified = 0;
try {
  checkBatches(['nim'], 32, (batch) => {
    const modules = batch.map(({ entry: { pageid }, source }) => {
      const name = `page${pageid}`;
      writeFileSync(join(cwd, `${name}.nim`), moduleSource(source, pageid));
      return `import ${name}`;
    });
    writeFileSync(join(cwd, 'driver.nim'), [...modules, ''].join('\n'));
    const exe = join(cwd, 'driver');
    run(
      process.env.NIM ?? 'nim',
      [
        'c',
        '--parallelBuild:1',
        '--checks:on',
        '--hints:off',
        ...(process.env.NIM_LIB ? [`--lib:${process.env.NIM_LIB}`] : []),
        `--path:${resolve('common-library')}`,
        `--nimcache:${join(cwd, 'cache')}`,
        'driver.nim',
      ],
      { cwd }
    );
    verified += checkNativeBatch(batch, 'nim', exe);
    console.log('Verified', verified);
  });
} finally {
  rmSync(cwd, { recursive: true, force: true });
}

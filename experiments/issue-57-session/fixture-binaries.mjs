import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';

export async function binaries(sources) {
  const dir = await mkdtemp(join(tmpdir(), 'ut-binaries-'));
  try {
    const java = join(dir, 'Main.java');
    const wat = join(dir, 'program.wat');
    await writeFile(java, sources.java);
    await writeFile(wat, sources.wat);
    execFileSync(process.env.JAVAC || 'javac', [
      '--release',
      '8',
      '-encoding',
      'UTF-8',
      '-g:none',
      '-d',
      dir,
      java,
    ]);
    return {
      wasm: [assembleWat(wat).toString('base64')],
      'jvm-class': [
        (await readFile(join(dir, 'Main.class'))).toString('base64'),
      ],
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

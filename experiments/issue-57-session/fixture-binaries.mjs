import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';

export async function binaries(sources, { machineHost = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'ut-binaries-'));
  try {
    const java = join(dir, 'Main.java');
    const wat = join(dir, 'program.wat');
    await writeFile(java, sources.java);
    await writeFile(wat, sources.wat);
    execFileSync(process.env.JAVAC || 'javac', [
      // Preserve Java 8 bytecode for the fixtures on newer JDKs.
      '-Xlint:-options',
      '--release',
      machineHost ? '11' : '8',
      '-encoding',
      'UTF-8',
      '-g:none',
      '-d',
      dir,
      ...(machineHost
        ? [
            fileURLToPath(
              new URL(
                '../../common-library/CommonLibrary.java',
                import.meta.url
              )
            ),
            fileURLToPath(
              new URL(
                '../../common-library/MachineHostIO.java',
                import.meta.url
              )
            ),
          ]
        : []),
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

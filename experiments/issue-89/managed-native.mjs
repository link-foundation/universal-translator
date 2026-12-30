// Optional fast path for bulk verification with precompiled common libraries.
// Each class or assembly gets its own directory, so a failed build cannot
// accidentally execute an older page. Each observation has its own workspace.
import { mkdtempSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, delimiter, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { native } from './typed-batches.mjs';

export function checkManaged(source, profile, runs, library) {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-managed-'));
  const host = resolve(library);
  try {
    if (profile === 'jvm') {
      const file = join(cwd, 'Program.j');
      writeFileSync(file, source);
      const args = ['-d', cwd, file];
      if (process.env.JASMIN_CLASSPATH) {
        run('java', [
          '-Xmx96m',
          '-cp',
          process.env.JASMIN_CLASSPATH,
          'jasmin.Main',
          ...args,
        ]);
      } else {
        run('jasmin', args);
      }
      const command = [
        '-Xmx96m',
        '-cp',
        [cwd, host].join(delimiter),
        'Program',
      ];
      assertBehavior(
        (_, _id, io) => native(io, 'java', command),
        source,
        profile,
        runs
      );
    } else {
      for (const file of ['MachineHostIO.dll', 'Program.runtimeconfig.json']) {
        copyFileSync(join(host, file), join(cwd, file));
      }
      const file = join(cwd, 'Program.il');
      const output = join(cwd, 'Program.dll');
      writeFileSync(file, source);
      run(process.env.ILASM || 'ilasm', [
        '-dll',
        '-quiet',
        `-output=${output}`,
        file,
      ]);
      assertBehavior(
        (_, _id, io) => native(io, 'dotnet', [output]),
        source,
        profile,
        runs
      );
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';

export function compilePascal(source, cwd) {
  writeFileSync(join(cwd, 'main.pas'), source);
  run(
    process.env.FPC ?? 'fpc',
    [
      '-v0',
      '-Sew',
      '-Co',
      '-Cr',
      ...(process.env.FPC_UNITS ? [`-Fu${process.env.FPC_UNITS}/*`] : []),
      `-Fu${resolve('common-library')}`,
      `-FU${cwd}`,
      '-omain',
      'main.pas',
    ],
    { cwd }
  );
  return join(cwd, 'main');
}

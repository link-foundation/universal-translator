import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function compileAgda(cwd, program) {
  function run(command, ...args) {
    try {
      execFileSync(command, args, { cwd, encoding: 'utf8' });
    } catch (error) {
      // Agda writes type errors to stdout.
      throw new Error(`${error.message}\n${error.stdout?.slice(-4000) ?? ''}`, {
        cause: error,
      });
    }
  }
  writeFileSync(join(cwd, 'Main.agda'), program);
  const stdlib = process.env.AGDA_STDLIB ?? '/usr/share/agda-stdlib';
  const src = join(stdlib, 'src');
  // Ubuntu ships prebuilt interfaces for a different Agda build. Agda
  // needs to replace them, and the package directory is read-only.
  mkdirSync(join(cwd, 'IO/Primitive'), { recursive: true });
  for (const file of ['IO/Primitive.agda', 'IO/Primitive/Finite.agda']) {
    copyFileSync(join(existsSync(src) ? src : stdlib, file), join(cwd, file));
  }
  run('agda', '-i', '.', '--compile', '--ghc-dont-call-ghc', 'Main.agda');
  run(
    process.env.AGDA_GHC ?? 'ghc',
    '-O0',
    '-j1',
    '-o',
    'agda',
    '-i.',
    '-main-is',
    'MAlonzo.Code.Main',
    'MAlonzo/Code/Main.hs',
    '--make'
  );
}

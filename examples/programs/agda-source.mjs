import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs';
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
  prepareAgdaLibrary(
    cwd,
    program,
    process.env.AGDA_STDLIB ?? '/usr/share/agda-stdlib'
  );
  writeFileSync(join(cwd, 'Main.agda'), program);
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

// Ubuntu packages prebuilt interfaces for a different Agda build. Stage
// writable sources so Agda can build compatible interfaces in isolation.
export function prepareAgdaLibrary(cwd, program, stdlib) {
  const src = join(stdlib, 'src');
  const root = existsSync(src) ? src : stdlib;
  // Scalar programs and independent references use the full IO module
  // and its transitive dependencies. Action programs need only primitives.
  const imports = program.matchAll(/^\s*(?:open\s+)?import\s+(\S+)/gmu);
  const primitives = ['IO.Primitive', 'IO.Primitive.Finite'];
  if (
    Array.from(imports).some(
      ([, name]) =>
        !name.startsWith('Agda.Builtin.') && !primitives.includes(name)
    )
  ) {
    cpSync(root, cwd, {
      recursive: true,
      filter: (file) => !file.endsWith('.agdai'),
    });
    return;
  }
  mkdirSync(join(cwd, 'IO/Primitive'), { recursive: true });
  // In stdlib 2.1 IO.Primitive re-exports Core. Both the old primitive
  // module and its new implementation can import Level.
  for (const file of ['IO/Primitive/Core.agda', 'Level.agda']) {
    if (existsSync(join(root, file))) {
      copyFileSync(join(root, file), join(cwd, file));
    }
  }
  for (const name of primitives) {
    const file = `${name.replaceAll('.', '/')}.agda`;
    copyFileSync(join(root, file), join(cwd, file));
  }
}

import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';

// Keep the extension. Rattle selects the dialect of each module by its path.
export function crateRoot(project) {
  const names = ['main.rt', 'main.rs', 'lib.rt', 'lib.rs'];
  const roots = ['src', '']
    .flatMap((folder) => names.map((name) => join(project, folder, name)))
    .filter(existsSync);
  if (roots.length !== 1) {
    throw new Error(
      'Expected exactly one crate root at the top level or in src (main.rt, main.rs, lib.rt or lib.rs)'
    );
  }
  return {
    source: roots[0],
    binary: basename(roots[0]).startsWith('main.'),
  };
}

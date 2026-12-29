import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Keep the extension. Rattle selects the dialect of each module by its path.
export function crateRoot(project) {
  const roots = ['main.rt', 'main.rs', 'lib.rt', 'lib.rs'].filter((name) =>
    existsSync(join(project, 'src', name))
  );
  if (roots.length !== 1) {
    throw new Error(
      'Expected exactly one crate root in src (main.rt, main.rs, lib.rt or lib.rs)'
    );
  }
  return {
    source: join(project, 'src', roots[0]),
    binary: roots[0].startsWith('main.'),
  };
}

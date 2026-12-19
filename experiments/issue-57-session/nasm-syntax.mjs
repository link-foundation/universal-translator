import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import samples from '../../data/grammars/nasm/scanner-samples.json' with { type: 'json' };

// Assemble reviewed examples only. Do not link or execute the object.
const directory = new URL('../../examples/rosetta/', import.meta.url);
const dir = mkdtempSync(join(tmpdir(), 'nasm-'));
function check(feature, source, ok) {
  const path = join(dir, 'input.asm');
  writeFileSync(path, source);
  const { status, stderr, error } = spawnSync(
    'nasm',
    ['-f', 'elf64', '-o', join(dir, 'out.o'), path],
    { encoding: 'utf8' }
  );
  if (error) {
    throw error;
  }
  if (status !== (ok ? 0 : 1) || (!ok && !stderr.includes('error:'))) {
    console.error(feature, status, stderr.slice(0, 200));
    process.exitCode = 1;
  }
  console.log(JSON.stringify({ feature, ok, status }));
}
try {
  for (const { feature, source, ok } of samples) {
    check(feature, source, ok);
  }
  for (const name of readdirSync(directory).sort()) {
    if (/^\d+\.json$/u.test(name)) {
      const { sources } = JSON.parse(readFileSync(new URL(name, directory)));
      if (typeof sources?.nasm === 'string') {
        check(name, sources.nasm, true);
      }
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

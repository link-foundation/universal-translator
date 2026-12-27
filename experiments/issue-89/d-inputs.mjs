// Compile independent recipes in batches. A static struct keeps each page's
// names private to that program. Dispatch without changing the user's argv.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { checkBatches, native } from './typed-batches.mjs';

const cwd = mkdtempSync(join(tmpdir(), 'ut-d-'));
const compiler = process.env.GDC ?? 'gdc';
const flags = ['-Wall', '-Werror', '-ftrapv', '-fbounds-check=on'];
const library = resolve('common-library');
let verified = 0;

try {
  run(
    compiler,
    [
      ...flags,
      '-c',
      join(library, 'common_library.d'),
      '-o',
      'common_library.o',
    ],
    { cwd }
  );
  checkBatches(['d'], 24, (batch) => {
    const cases = [];
    const programs = batch.map(({ entry: { pageid }, source }) => {
      cases.push(`case "${pageid}": Page${pageid}.main(); return;`);
      return `struct Page${pageid} {\n${source.replace(/^(?!import )(?=\S)/mu, 'static:\n')}\n}`;
    });
    const driver = `void main() {
      import core.stdc.stdlib : getenv;
      import std.string : fromStringz;
      switch (fromStringz(getenv("UT_PAGE_ID"))) {
        ${cases.join('\n')}
        default: assert(false);
      }
    }`;
    writeFileSync(join(cwd, 'batch.d'), [...programs, driver].join('\n'));
    const exe = join(cwd, 'batch');
    run(
      compiler,
      [...flags, '-I', library, 'batch.d', 'common_library.o', '-o', exe],
      { cwd }
    );
    for (const {
      entry: { pageid },
      runs,
      source,
    } of batch) {
      const observe = (code, id, fixture) =>
        native(fixture, exe, [], {
          ...process.env,
          UT_PAGE_ID: String(pageid),
        });
      try {
        assertBehavior(observe, source, 'd', runs);
      } catch (cause) {
        throw new Error(`D page ${pageid}`, { cause });
      }
      verified++;
    }
    console.log('Verified', verified);
  });
} finally {
  rmSync(cwd, { recursive: true, force: true });
}

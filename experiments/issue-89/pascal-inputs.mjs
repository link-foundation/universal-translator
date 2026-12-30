import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBatches, checkNativeBatch } from './typed-batches.mjs';
import { compilePascal } from './pascal-compiler.mjs';

const cwd = mkdtempSync(join(tmpdir(), 'ut-pascal-'));
let verified = 0;
try {
  checkBatches(['pascal'], 1, (batch) => {
    try {
      const exe = compilePascal(batch[0].source, cwd);
      verified += checkNativeBatch(batch, 'pascal', exe);
    } catch (cause) {
      console.error('Pascal page', batch[0].entry.pageid, cause);
      process.exitCode = 1;
    }
  });
  console.log('Verified', verified);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}

// Exercise two independent producers against one temporary local file.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { appendFile, readFile } from '../../common-library/common-library.mjs';

const run = promisify(execFile);
const records = (prefix) =>
  Array.from({ length: 64 }, (_, n) => `${prefix} 🍏 ${n}\n`);

if (process.argv[2] === '--producer') {
  for (const text of records(process.argv[4])) {
    appendFile(process.argv[3], text);
  }
} else {
  const dir = mkdtempSync(join(tmpdir(), 'ut-append-'));
  try {
    const file = join(dir, 'passwd');
    const names = ['left', 'right'];
    const results = await Promise.allSettled(
      names.map((name) =>
        run(process.execPath, [
          fileURLToPath(import.meta.url),
          '--producer',
          file,
          name,
        ])
      )
    );
    for (const result of results) {
      if (result.status === 'rejected') {
        throw result.reason;
      }
    }
    const rows = readFile(file).split('\n');
    assert.equal(rows.pop(), '');
    assert.deepEqual(
      rows.map((row) => `${row}\n`).sort(),
      names.flatMap(records).sort()
    );
    console.log(
      'Both producers appended 64 distinct UTF-8 records with no losses or duplicates.'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

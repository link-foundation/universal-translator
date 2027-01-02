// Probe the two consumer layouts requested by issue 33 without modifying
// either checkout or executing any of its code.
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fingerprint, runSync } from '../../bin/sync.js';

function check(root, drift) {
  let output = '';
  const code = runSync(['--root', root, '--json'], {
    write: (text) => {
      output += text;
    },
    stderr: () => {},
  });
  const report = JSON.parse(output);
  assert.equal(code, Number(drift.length > 0));
  assert.equal(report.clean, drift.length === 0);
  assert.deepEqual(report.gaps, []);
  assert.deepEqual(report.drift, drift);
  console.log(JSON.stringify({ code, ...report }));
}

function probe(source, id, rust) {
  const root = mkdtempSync(join(tmpdir(), 'consumer-sync-'));
  try {
    const files = {};
    for (const [engine, path] of [
      ['javascript', 'js/src/index.js'],
      ['rust', rust],
    ]) {
      const bytes = readFileSync(join(source, path));
      mkdirSync(join(root, dirname(path)), { recursive: true });
      writeFileSync(join(root, path), bytes);
      files[engine] = [{ path, sha256: fingerprint(bytes) }];
    }
    console.log(id, JSON.stringify(files));
    const manifest = {
      version: 1,
      engines: Object.keys(files),
      modules: [{ id, files }],
    };
    writeFileSync(join(root, 'parity.json'), JSON.stringify(manifest));
    check(root, []);
    writeFileSync(join(root, rust), '\n', { flag: 'a' });
    check(root, [
      { module: id, engine: 'rust', path: rust, status: 'changed' },
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const [, , notation, language] = process.argv;
if (!notation || !language) {
  throw new Error(
    'Supply paths to links-notation and meta-language checkouts.'
  );
}
probe(notation, 'links-notation', 'rust/links-notation/src/lib.rs');
probe(language, 'meta-language', 'rust/src/lib.rs');

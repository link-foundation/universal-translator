// Check the compiled table against the original ES module in enumeration order.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { naturalSources } from '../../js/src/natural/sources.js';
import { readSource } from './module-bindings.mjs';
import { translateTextModule } from './text-functions.mjs';

const path = 'js/src/natural/sources.js';
const { output, dependencies } = translateTextModule(
  readSource(path),
  'javascript',
  path
);
const directory = mkdtempSync(join(tmpdir(), 'natural-table-'));
try {
  for (const [file, content] of dependencies) {
    writeFileSync(join(directory, basename(file)), content);
  }
  writeFileSync(
    join(directory, 'main.rs'),
    `${output}
fn main() {
    for (key, value) in NATURAL_SOURCES.read().unwrap().iter() {
        print!("{}:{}{}:{}", key.len(), key, value.len(), value);
    }
}
`
  );
  const binary = join(directory, 'probe');
  execFileSync('rustc', [
    '--edition=2021',
    '-Dwarnings',
    '-C',
    'debuginfo=0',
    join(directory, 'main.rs'),
    '-o',
    binary,
  ]);
  const expected = Object.entries(naturalSources)
    .flat()
    .map((text) => `${Buffer.byteLength(text)}:${text}`)
    .join('');
  const actual = execFileSync(binary, [], {
    maxBuffer: Buffer.byteLength(expected) + 1,
  });
  assert.ok(
    actual.equals(Buffer.from(expected)),
    'Catalogue bytes or key order differ'
  );
  console.log(
    `Matched ${Object.keys(naturalSources).length} entries, ${actual.length} bytes with length prefixes, ${dependencies.size} translated dependencies.`
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}

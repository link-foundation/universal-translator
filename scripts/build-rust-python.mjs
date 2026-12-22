// Rebuild the synchronous browser reader from the native translator source.
// rustup target add wasm32-unknown-unknown
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

execFileSync(
  'cargo',
  [
    'build',
    '-j',
    '1',
    '--locked',
    '--manifest-path',
    'scripts/rust-python/Cargo.toml',
    '--target-dir',
    resolve('target'),
    '--release',
    '--target',
    'wasm32-unknown-unknown',
  ],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      RUSTFLAGS: `--remap-path-prefix=${process.env.CARGO_HOME ?? resolve(homedir(), '.cargo')}=/cargo --remap-path-prefix=${resolve('.')}=/src`,
    },
  }
);
const bytes = readFileSync(
  'target/wasm32-unknown-unknown/release/rust_python.wasm'
);
// Separate static data chunks keep each browser module under 500 KiB.
const encoded = bytes.toString('base64');
const middle = Math.ceil(encoded.length / 2);
for (const [i, data] of [
  encoded.slice(0, middle),
  encoded.slice(middle),
].entries()) {
  const file = `js/src/rust-python-${i}.json`;
  const content = `${JSON.stringify(data)}\n`;
  if (process.argv.includes('--check')) {
    if (readFileSync(file, 'utf8') !== content) {
      throw new Error(
        `Rebuild ${file} with node scripts/build-rust-python.mjs`
      );
    }
  } else {
    writeFileSync(file, content);
  }
}

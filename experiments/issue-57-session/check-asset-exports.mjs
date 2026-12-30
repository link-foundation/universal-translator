// Compile in a matching repository layout. Exercise the generated public
// names as a downstream crate would, and reject stale assets at compile time.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import * as actual from '../../js/src/formal/rocq-runtime.js';
import { readSource } from './module-bindings.mjs';
import { translateAssetModule } from './asset-exports.mjs';

const path = 'js/src/formal/rocq-runtime.js';
const asset = 'data/runtime/rocq-reals.json';
const rust = 'rust/src/formal/runtime.rs';
const { output } = translateAssetModule(readSource(path), 'javascript', path);
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const directory = mkdtempSync(join(tmpdir(), 'asset-exports-'));
  try {
    for (const file of [rust, asset]) {
      mkdirSync(dirname(join(directory, file)), { recursive: true });
    }
    writeFileSync(join(directory, rust), output);
    const raw = readSource(asset);
    writeFileSync(join(directory, asset), raw);
    const program = `#[path="${rust}"] pub mod runtime;
fn main() {
    print!("{}\\0{}", runtime::rocqRuntime, runtime::rocqReals);
}
`;
    writeFileSync(join(directory, 'main.rs'), program);
    const args = ['--edition=2021', '-Dwarnings', 'main.rs', '-o', 'verify'];
    const options = { cwd: directory, encoding: 'utf8', timeout: 30000 };
    execFileSync('rustc', args, options);
    assert.deepEqual(Object.keys(actual).sort(), ['rocqReals', 'rocqRuntime']);
    assert.equal(
      execFileSync(join(directory, 'verify'), [], options),
      `${actual.rocqRuntime}\0${actual.rocqReals}`
    );
    writeFileSync(join(directory, asset), raw.replace('From', 'from'));
    const stale = spawnSync('rustc', args, options);
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, /E0080/u);
    console.log(
      'Both exported texts match JavaScript. Rust rejects a same-length JSON change at compile time.'
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

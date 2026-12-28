// Check all rows and both lookup directions using the actual Rust module.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSource } from './module-bindings.mjs';
import { translateTableModule } from './table-exports.mjs';

const source = readSource('rust/src/natural/levels.rs');
const { output } = translateTableModule(source, 'rust');
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const api = await import(
    `data:text/javascript;base64,${Buffer.from(output).toString('base64')}`
  );
  const keys = [
    ...new Set([
      'unknown',
      ...Array.from(source.matchAll(/"([\w-]+)"/gu), (m) => m[1]),
    ]),
  ];
  const input = `mod tables {
${source}}
use tables::*;
fn main(){
    for row in LEVELS {
        println!("{}|{}|{:?}",row.name,row.templates.join(","),row.associativity);
    }
    for key in std::env::args().skip(1) {
        println!("{}|{}|{}|{}|{}",
            level_index(&key),
            level_of_template(&key).map(|i|i.to_string()).unwrap_or_default(),
            binary_template(&key).unwrap_or_default(),
            unary_template(&key).unwrap_or_default(),
            operator_of_template(&key).unwrap_or_default());
    }
}
`;
  const directory = mkdtempSync(join(tmpdir(), 'table-exports-'));
  try {
    const binary = join(directory, 'probe');
    execFileSync('rustc', ['--edition=2021', '-Dwarnings', '-', '-o', binary], {
      input,
      timeout: 30000,
    });
    const result = execFileSync(binary, keys, {
      encoding: 'utf8',
      timeout: 30000,
    });
    const rows = api.LEVELS.map((row) =>
      [row.name, row.templates.join(','), row.associativity].join('|')
    );
    const queries = keys.map((key) =>
      [
        api.levelIndex(key),
        api.levelOfTemplate(key),
        api.binaryTemplate(key),
        api.unaryTemplate(key),
        api.operatorOfTemplate(key),
      ].join('|')
    );
    assert.equal(result, [...rows, ...queries, ''].join('\n'));
    console.log(
      `Matched ${rows.length} records and ${5 * keys.length} ordered lookups against Rust.`
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

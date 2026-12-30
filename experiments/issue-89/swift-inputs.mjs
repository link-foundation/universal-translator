// Batch the compiler, but run each program and fixture in a fresh process and
// working directory. Only reviewed typed recipes are candidates.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { native, checkBatches } from './typed-batches.mjs';

let verified = 0;
function checkBatch(batch) {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-swift-compile-'));
  try {
    const binary = join(cwd, 'test');
    const functions = batch.map(
      ({ entry: { pageid }, source }) => `func page${pageid}() {\n${source}\n}`
    );
    const dispatch = batch.map(
      ({ entry: { pageid } }) => `case "${pageid}": page${pageid}()`
    );
    writeFileSync(
      join(cwd, 'main.swift'),
      [
        'import Foundation',
        ...functions,
        'switch ProcessInfo.processInfo.environment["UT_PAGE"] {',
        ...dispatch,
        'default: fatalError()',
        '}',
      ].join('\n')
    );
    run(
      'swiftc',
      [
        '-j',
        '1',
        '-Onone',
        resolve('common-library/CommonLibrary.swift'),
        'main.swift',
        '-o',
        binary,
      ],
      { cwd }
    );
    for (const {
      source,
      runs,
      entry: { pageid },
    } of batch) {
      const observe = (code, target, fixture) =>
        native(fixture, binary, [], {
          ...process.env,
          UT_PAGE: String(pageid),
        });
      try {
        assertBehavior(observe, source, 'swift', runs);
        verified++;
      } catch (error) {
        throw new Error(`Swift page ${pageid}`, { cause: error });
      }
    }
    console.log('Verified', verified);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
checkBatches(['swift', 'swift@1'], 25, checkBatch);

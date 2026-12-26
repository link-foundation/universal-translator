import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'test-anywhere';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import {
  javascriptEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

// Independently specified stdout is checked on the reference and the
// generated JavaScript readback. These checks provide no independent
// source in the destination profile and no native compiler evidence.
const controlled = ['hebrew', 'minimal-hebrew'];
const imperative = [...controlled, 'blood', 'crystal', 'kova', 'rattle'];
const scalar = [...imperative, 'elixir'];
const all = [...scalar, 'agda'];
const samples = [
  [19, all],
  [96, all],
  [7349, all],
  [7485, all],
  [1595, scalar],
  [7414, scalar],
  [1172, imperative],
  [1175, imperative],
  [1181, imperative],
  [11125, imperative],
  [1173, controlled],
  [10805, controlled],
];

describe('Rosetta Code generated readbacks for additional profiles', () => {
  const tasks = readCatalog();
  for (const [id, readbackTargets] of samples) {
    it(`checks page ${id} against pinned behavior`, async () => {
      const task = (await tasks).find(({ pageid }) => pageid === id);
      const fixture = JSON.parse(
        await readFile(
          new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
          'utf8'
        )
      );
      assert.equal(fixture.revision, task.revision);
      const failures = [];
      const passed = [];
      verifyContract(
        fixture,
        task,
        [javascriptEngine()],
        (problem) => failures.push(problem),
        [],
        {
          formats: [],
          readbackTargets,
          record(target, stage, ok) {
            if (ok) {
              passed.push(target);
            }
          },
        }
      );
      assert.deepEqual(failures, []);
      assert.deepEqual(passed, [
        'javascript',
        ...readbackTargets.map((id) => `${id} (readback)`),
      ]);
    });
  }
});

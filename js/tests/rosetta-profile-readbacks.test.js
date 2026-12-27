import {
  attachSupplement,
  literalPages,
  classicInputs,
  classicPages,
  integerInputs,
  literalInputs,
  priorityInputs,
} from '../../examples/rosetta/priority/supplemental.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'test-anywhere';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import {
  javascriptEngine,
  fixtureObserver,
  verifySource,
  caseProblems,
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
  [16, all],
  [1623, all],
  [96, all],
  [7349, all],
  [7485, all],
  [1595, scalar],
  [7361, scalar],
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

describe('Independent Rosetta inputs', () => {
  it('rejects stale and overlapping supplemental inputs', async () => {
    const references = new Map();
    for (const pageid of classicPages) {
      references.set(
        pageid,
        JSON.parse(
          await readFile(
            new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
            'utf8'
          )
        ).sources.python
      );
    }
    const fixtures = () =>
      new Map(
        [...literalPages, 1172, ...classicPages].map((pageid) => [
          pageid,
          { revision: 1, sources: { python: references.get(pageid) ?? '' } },
        ])
      );
    const inputs = fixtures();
    const hashes = attachSupplement(inputs, [], []);
    assert.throws(() => attachSupplement(inputs, [], [], hashes), /Duplicate/u);
    const stale = fixtures();
    stale.get(19).revision++;
    assert.throws(
      () => attachSupplement(stale, [], [], hashes),
      /Changed supplemental/u
    );
  });
  for (const pageid of [
    ...literalPages,
    ...classicPages,
    1172,
    781,
    7361,
    6845,
    8460,
    11948,
  ]) {
    it(`checks every supplemental source for page ${pageid}`, async () => {
      const fixture = JSON.parse(
        await readFile(
          new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
          'utf8'
        )
      );
      const inputs = classicPages.includes(pageid)
        ? classicInputs(pageid, fixture.sources.python)
        : literalPages.includes(pageid)
          ? literalInputs(fixture.sources.python)
          : pageid === 7361
            ? priorityInputs(
                JSON.parse(
                  (await readFile(controlledFile, 'utf8'))
                    .split('\n')
                    .find((line) => line.startsWith('{"pageid":7361,'))
                ).rows
              )
            : integerInputs(fixture.sources.python);
      const observe = fixtureObserver();
      Object.assign(fixture.sources, inputs);
      if ([2206, 22873].includes(pageid)) {
        assert.deepEqual(Object.keys(inputs), controlled);
        assert.ok(
          caseProblems(fixture, { pageid, revision: fixture.revision })
            .join(' ')
            .includes('missing independent source coverage (6/')
        );
      } else if (pageid !== 7361) {
        assert.deepEqual(
          caseProblems(fixture, { pageid, revision: fixture.revision }),
          []
        );
      }
      for (const id of Object.keys(inputs)) {
        verifySource(fixture, id, javascriptEngine(), observe);
      }
    });
  }
});

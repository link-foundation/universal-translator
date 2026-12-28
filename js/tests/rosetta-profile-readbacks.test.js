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
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'test-anywhere';
import { translationOnly } from './translation-only.js';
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
  [2206, all],
  [22873, all],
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
    it(`checks generated translations and readbacks for page ${id}`, async () => {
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
        ...(translationOnly ? [] : ['javascript']),
        ...readbackTargets.map((id) => `${id} (readback)`),
      ]);
    });
  }
});

describe('Independent Rosetta inputs', () => {
  it('keeps the Crystal decimal accumulators wide after reinitialization', () => {
    const fixture = JSON.parse(
      readFileSync(new URL('../../examples/rosetta/469.json', import.meta.url))
    );
    const { crystal } = classicInputs(469, fixture.sources.python);
    for (const name of ['left', 'right']) {
      assert.equal(crystal.split(`${name} = 0_i64\n`).length - 1, 2);
    }
  });

  it('declares signed, mutable integer locals in Blood and Kova', () => {
    const { blood, kova } = integerInputs('n = 0 - 99\nn = n + 1\nprint(n)\n');
    assert.match(blood, /let n: i64 = 0\n +n = 0 - 99\n +n = n \+ 1/u);
    assert.match(kova, /var n: i64 = 0\n +n = 0 - 99\n +n = n \+ 1/u);
  });

  it('keeps Kova locals distinct from main and imports Unicode helpers without file input', () => {
    const { kova } = integerInputs(
      'utmain = 1\nmain = utmain + 1\nprint(main)\n'
    );
    assert.match(kova, /ututmain = utmain \+ 1/u);
    assert.doesNotMatch(kova, /var main:/u);
    const { sources } = JSON.parse(
      readFileSync(new URL('../../examples/rosetta/832.json', import.meta.url))
    );
    const lengths = classicInputs(832, sources.python).kova;
    assert.match(lengths, /import std::utf8/u);
    assert.match(lengths, /utf8::count/u);
  });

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
  const priority = [
    117, 245, 250, 252, 403, 475, 479, 955, 1658, 1917, 2221, 6131, 7361, 7456,
    7796, 8068, 8170, 9350, 11503, 12953, 13607,
  ];
  for (const pageid of [
    ...literalPages,
    ...classicPages,
    1172,
    781,
    ...priority,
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
          : priority.includes(pageid)
            ? priorityInputs(
                JSON.parse(
                  (await readFile(controlledFile, 'utf8'))
                    .split('\n')
                    .find((line) => line.startsWith(`{"pageid":${pageid},`))
                ).rows,
                pageid
              )
            : integerInputs(fixture.sources.python);
      const observe = fixtureObserver();
      Object.assign(fixture.sources, inputs);
      if (priority.includes(pageid)) {
        assert.match(
          inputs.gml,
          [479, 8068].includes(pageid)
            ? /ut_rename_path/u
            : /show_debug_message/u
        );
      } else {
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

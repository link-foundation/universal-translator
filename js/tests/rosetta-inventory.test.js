import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import {
  checkCatalog,
  fetchCatalog,
  taskCategories,
} from '../../scripts/rosetta-catalog.mjs';
import {
  completeTasks,
  inventoryPlan,
  inventoryProblems,
  inventoryReport,
} from '../../scripts/check-rosetta.mjs';
import {
  checkTargetEditions,
  publishedCoverage,
} from '../../scripts/rosetta-coverage.mjs';
import { inventoryProjection } from '../../scripts/rosetta-contracts.mjs';

const page = (pageid) => ({ pageid, ns: 0, title: `Task ${pageid}` });
const pinned = taskCategories.map((category, index) => ({
  ...page(index + 1),
  categories: [category],
  revision: 100 + index,
}));

it('detects a missing or different default edition in controlled language listings', () => {
  const natural = (versions) => [{ id: 'english', versions }];
  const current = natural([{ version: '2', default: true }]);
  const rust = (naturalLanguages) => ({ languages: [], naturalLanguages });
  checkTargetEditions([], current, rust(current));
  assert.throws(
    () => checkTargetEditions([], current, rust(natural([]))),
    /missing in Rust: english@2 \(default\)/u
  );
  assert.throws(
    () => checkTargetEditions([], natural([{ version: '2' }]), rust(current)),
    /missing in JavaScript: english@2 \(default\)/u
  );
});

function challengedAfter(
  pages,
  continued = false,
  allowChallenge = true,
  tasks = pinned
) {
  let calls = 0;
  return checkCatalog(tasks, {
    allowChallenge,
    fetchResponse() {
      calls++;
      if (calls === 1) {
        return globalThis.Response.json({
          query: { categorymembers: pages },
          ...(continued ? { continue: { cmcontinue: 'next' } } : {}),
        });
      }
      return new globalThis.Response('challenge', {
        status: 403,
        headers: { 'cf-mitigated': 'challenge' },
      });
    },
  });
}

describe('partial Rosetta Code membership observations', () => {
  it('shows reviewable rows for changes and retains drift if the revision lookup fails', async () => {
    for (const denied of [false, true]) {
      const calls = [];
      const fetchResponse = (url) => {
        const query = new URL(url).searchParams;
        calls.push(query);
        if (query.has('pageids')) {
          return denied
            ? new globalThis.Response('Forbidden', { status: 403 })
            : globalThis.Response.json({
                query: {
                  pages: [3, 2].map((id) => ({
                    ...page(id),
                    revisions: [{ revid: 200 + id }],
                  })),
                },
              });
        }
        const first = query.get('cmtitle') === `Category:${taskCategories[0]}`;
        return globalThis.Response.json({
          query: { categorymembers: first ? [page(1), page(2)] : [page(3)] },
        });
      };
      await assert.rejects(
        checkCatalog(pinned, { fetchResponse, verbose: true }),
        ({ message }) => {
          assert.match(message, /added: Task 3/u);
          assert.match(message, /changed title or categories: Task 2/u);
          if (denied) {
            assert.match(message, /HTTP 403/u);
          } else {
            assert.match(
              message,
              /"pageid":2,"title":"Task 2","revision":202,"categories":\["Programming_Tasks"\]/u
            );
            assert.match(
              message,
              /"pageid":3,"title":"Task 3","revision":203,"categories":\["Draft_Programming_Tasks"\]/u
            );
          }
          return true;
        }
      );
      assert.equal(calls.length, 3);
      assert.equal(calls[2].get('pageids'), '2|3');
    }
  });

  it('retains known additions, renames, moves and removals on later challenges', async () => {
    for (const allow of [true, false]) {
      await assert.rejects(
        challengedAfter([page(3)], true, allow),
        /added: Task 3/u
      );
      await assert.rejects(
        challengedAfter([{ ...page(1), title: 'Rename' }], true, allow),
        /changed title or categories: Rename/u
      );
      await assert.rejects(
        challengedAfter([page(2)], true, allow),
        /changed title or categories: Task 2/u
      );
      await assert.rejects(
        challengedAfter([page(2)], false, allow),
        /removed: Task 1/u
      );
    }
  });

  it('never infers removals from an unfinished category or passes an unverified default branch', async () => {
    const morePinned = [...pinned, { ...pinned[0], ...page(3) }];
    assert.equal(
      (await challengedAfter([page(1)], true, true, morePinned)).skipped,
      true
    );
    await assert.rejects(
      challengedAfter([page(1)], false, true, morePinned),
      /removed: Task 3/u
    );
    for (const continued of [true, false]) {
      const result = await challengedAfter([page(1)], continued);
      assert.equal(result.skipped, true);
      await assert.rejects(
        challengedAfter([page(1)], continued, false),
        /administrator/u
      );
    }
  });

  it('rejects matching rows accompanied by API errors or warnings', async () => {
    for (const diagnostic of [
      { errors: [{ code: 'internal_api_error' }] },
      { warnings: { query: { warnings: 'Results truncated' } } },
    ]) {
      let calls = 0;
      await assert.rejects(
        checkCatalog(pinned, {
          allowChallenge: true,
          fetchResponse() {
            calls++;
            return globalThis.Response.json({
              query: { categorymembers: [page(calls)] },
              ...(calls === 2 ? diagnostic : {}),
            });
          },
        }),
        /Rosetta Code returned .*Category:Draft_Programming_Tasks/u
      );
    }
  });

  it('rejects malformed continuations and changes to the original request', async () => {
    for (const continuation of [
      null,
      false,
      { cmcontinue: [] },
      { cmcontinue: ' ' },
      { cmcontinue: 'next', cmtitle: 'other' },
    ]) {
      await assert.rejects(
        fetchCatalog(
          async () => ({
            query: { categorymembers: [page(1)] },
            continue: continuation,
          }),
          { revisions: false }
        ),
        /Invalid or repeated continuation/u
      );
    }
  });
});

describe('Rosetta Code inventory memory use', () => {
  it('loads each direct map once per pass and retains malformed entries', () => {
    const reads = [];
    const fixtures = new Map(
      pinned.map(({ pageid, revision }) => [
        pageid,
        {
          revision,
          source: 'print()',
          sources: {
            python: 'print()',
            rust: 'fn main() {}',
            go: pageid === 1 ? null : 'package main',
          },
          runs: [{ stdout: '' }],
        },
      ])
    );
    const project = inventoryProjection((id) => {
      reads.push(id);
      return fixtures.get(id).sources;
    });
    const direct = new Map(
      [...fixtures].map(([id, test]) => [
        id,
        project(globalThis.structuredClone(test), id),
      ])
    );
    const { sources } = direct.get(1);
    assert.deepEqual(Object.keys(sources), ['python', 'rust', 'go']);
    assert.equal(sources.python, 'print()');
    assert.deepEqual(reads, []);
    const gaps = inventoryProblems(pinned, direct);
    assert.deepEqual(gaps, inventoryProblems(pinned, fixtures));
    assert.deepEqual(reads, [1, 2]);
    assert.deepEqual(
      inventoryReport(pinned, direct, gaps),
      inventoryReport(pinned, fixtures, gaps)
    );
    assert.deepEqual(reads, [1, 2, 1, 2]);
    assert.equal(sources.go, null);
    assert.deepEqual(reads, [1, 2, 1, 2, 1]);
  });

  it('keeps priority recipes and malformed maps available for validation', () => {
    const project = inventoryProjection(() => assert.fail('unexpected read'));
    for (const fixture of [
      { scope: 'priority', sources: { go: 'package main' } },
      { sources: [] },
      { sources: null },
      { sources: 'invalid' },
    ]) {
      assert.deepEqual(
        project(globalThis.structuredClone(fixture), 1),
        fixture
      );
    }
  });
});

describe('Rosetta Code shard reporting', () => {
  const draft = {
    scope: 'priority',
    revision: pinned[1].revision,
    source: 'console.log(1)',
    sources: { python: 'print(1)', rust: 'rust', go: 'go' },
    runs: [{ stdout: '1\n' }],
  };
  const plan = (fixture, shard) => {
    const contracts = new Map([[2, fixture]]);
    return inventoryPlan(
      pinned,
      contracts,
      inventoryProblems(pinned, contracts),
      {
        ROSETTA_WARN_INCOMPLETE: 'true',
        ROSETTA_DIRECTION_SHARD: shard,
      }
    );
  };

  it('blocks absent and draft contracts on every shard even with the old warning flag', () => {
    for (const shard of ['1/2', '2/2']) {
      const result = plan(draft, shard);
      assert.deepEqual(
        result.blockers.map((task) => task.pageid),
        [1, 2]
      );
      assert.equal(result.primary, shard === '1/2');
      assert.deepEqual(result.malformed, []);
      for (const broken of [
        { revision: -1 },
        { sources: { ...draft.sources, rubby: 'typo' } },
        { sources: { ...draft.sources, javascript: 'ignored' } },
        { sources: { ...draft.sources, go: null } },
        { binaries: { wasmm: ['YQ=='] } },
        { binaries: { wasm: ['?'] } },
        { binaries: { wasm: ['YQ=='] } },
        { sources: { ...draft.sources, ruby: '   ' } },
        { source: ' ' },
        { binaries: [] },
        { binaries: null },
      ]) {
        const blocked = plan({ ...draft, ...broken }, shard);
        assert.equal(blocked.blockers.length, 2);
        assert.deepEqual(
          blocked.malformed.map((task) => task.pageid),
          [2]
        );
      }
    }
    assert.throws(() => plan(draft, '0/2'), /Invalid Rosetta Code shard/u);
  });

  it('identifies ignored observations on the affected run of a partial contract', () => {
    const result = plan(
      {
        ...draft,
        runs: [...draft.runs, { stdout: '', stdErr: 'oops', writen: {} }],
      },
      '2/2'
    );
    assert.equal(result.malformed.length, 1);
    assert.ok(
      result.malformed[0].problems.includes(
        'unknown run 2 fields: stdErr, writen'
      )
    );
  });

  it('still executes complete contracts in a shard with other gaps', () => {
    const gaps = [{ ...pinned[0], problems: ['missing'] }];
    assert.deepEqual(completeTasks(pinned, gaps), [pinned[1]]);
    assert.deepEqual(completeTasks([pinned[0]], gaps), []);
    assert.deepEqual(completeTasks(pinned, []), pinned);
  });

  it('shows only current absent leads and keeps them outside coverage counts', () => {
    const contracts = new Map([[2, draft]]);
    const records = pinned.map((task) => ({
      ...task,
      sha1: 'abc',
      examples: [{ id: 'python', stage: 'trailing-newline' }],
    }));
    const paired = new Map(records.map((row) => [row.pageid, row]));
    const unpaired = new Map(
      records.map((row) => [row.pageid, { ...row, examples: [] }])
    );
    const audit = publishedCoverage(pinned, paired, unpaired);
    const report = inventoryReport(
      pinned,
      contracts,
      inventoryProblems(pinned, contracts),
      audit.diagnoses,
      audit
    );
    assert.match(report.summary, /0\/2 populated/u);
    assert.match(report.summary, /1 priority drafts/u);
    assert.match(
      report.summary,
      /1 Task 1 — published output differs by one newline/u
    );
    assert.doesNotMatch(report.summary, /2 Task 2/u);
    paired.delete(1);
    assert.equal(
      publishedCoverage(pinned, paired, unpaired).review.has(1),
      false
    );
  });
});

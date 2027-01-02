import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import {
  snapshot,
  regressions,
} from '../../scripts/check-rosetta-regressions.mjs';

const task = { pageid: 7, title: 'Example', revision: 2 };
const missing = { ...task, pageid: 9 };
const draft = {
  revision: 2,
  scope: 'priority',
  source: 'console.log(1)',
  sources: { python: 'print(1)', go: 'println(1)', rust: 'println!("1");' },
  runs: [{ stdout: '1\n' }],
};
const pages = (fixture) =>
  snapshot([task, missing], new Map([[task.pageid, fixture]]));

it('allows inherited gaps and new partial contracts with valid priority inputs', () => {
  const base = pages(draft);
  assert.ok(base[0].partial);
  assert.ok(base[1].absent);
  assert.deepEqual(regressions(base, pages(draft)), []);
  assert.deepEqual(
    regressions(
      base,
      snapshot(
        [task, missing],
        new Map([
          [7, draft],
          [9, draft],
        ])
      )
    ),
    []
  );
});

it('tracks each independent input even if another profile gains coverage', () => {
  const base = pages({
    ...draft,
    sources: { ...draft.sources, ruby: 'puts 1' },
    binaries: { wasm: greeting.binaries.wasm },
  });
  const changed = pages({
    ...draft,
    sources: { ...draft.sources, lua: 'print(1)' },
    binaries: { 'jvm-class': greeting.binaries['jvm-class'] },
  });
  assert.deepEqual(regressions(base, changed), [
    '7 (Example) lost inputs: ruby, wasm',
  ]);
});

it('rejects disappearing pages, lost contracts and new uncovered pages', () => {
  const current = snapshot([task, { ...missing, pageid: 10 }], new Map());
  assert.deepEqual(regressions(pages(draft), current), [
    '7 (Example) lost contract',
    '9 (Example) removed from catalog',
    '10 (Example) new task without contract',
  ]);
});

it('rejects stale and malformed contracts even when the page had gaps', () => {
  for (const change of [
    { revision: 1 },
    { source: '  ' },
    { sources: { ...draft.sources, ruby: 5 } },
    { sources: { ...draft.sources, python: '' } },
    { sources: { ...draft.sources, unknown: 'text' } },
    { binaries: { wasm: ['!'] } },
    { runs: [] },
    { scope: undefined },
  ]) {
    assert.throws(
      () => pages({ ...draft, ...change }),
      /Malformed Rosetta|Empty/u
    );
  }
});

it('retains intentionally empty programs as inputs for the Empty program task', () => {
  const empty = {
    ...draft,
    source: '',
    sources: { ...draft.sources, python: '' },
    runs: [{ stdout: '' }],
  };
  const [page] = snapshot(
    [{ ...task, pageid: 96, title: 'Empty program' }],
    new Map([[96, empty]])
  );
  assert.deepEqual(page.inputs, ['javascript', 'python', 'go', 'rust']);
});

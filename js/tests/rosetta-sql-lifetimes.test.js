import { verbatimInput } from '../../examples/rosetta/priority/recipe-sql-compact.mjs';
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { releasePayload } from '../../examples/rosetta/priority/recipe-sql-lifetimes.mjs';

const columns = ['v_cell0', 'v_cell1', 'v_cell2', 'v_cell3'];
it('moves only a literal table with one consumer and preserves the branch target', () => {
  const key = columns[0];
  const value = `json_array('${'abc'.repeat(350)}', 'it''s')`;
  const steps = [
    { key, value, next: 1 },
    { test: '(v_cell1 < 2)', next: 3 },
    { key: columns[2], value: "json_extract(v_cell0, '$[1]')", next: 3 },
  ];
  const moved = releasePayload(steps, columns);
  assert.deepEqual(
    moved.map((row) => row.next),
    [1, 5, 3, 4, 5]
  );
  assert.equal(moved[2].value, value);
  assert.equal(moved[4].value, "json_array('')");
  const dynamic = [
    { key, value: value.replace("'it''s'", 'v_cell3'), next: 1 },
    ...steps.slice(1),
  ];
  assert.equal(releasePayload(dynamic, columns), dynamic);
  const repeated = [...steps, { output: key, next: 4 }];
  assert.equal(releasePayload(repeated, columns), repeated);
});

it('clears the previous line only if every pass initializes it before use', () => {
  const steps = [
    { key: 'v_cell0', value: 'json_array(500001, 1)', next: 1 },
    { test: '(v_cell1 < 2)', next: 8 },
    { key: 'v_cell2', value: "json_extract(v_cell0, '$[0]')", next: 3 },
    { test: '(v_cell1 < v_cell2)', next: 5 },
    { key: 'v_cell1', value: '(v_cell1 + 1)', next: 3 },
    { key: 'v_cell3', value: "''", next: 6 },
    { output: 'v_cell3', next: 7 },
    { key: 'v_cell1', value: '(v_cell1 + 1)', next: 1 },
  ];
  const cleared = releasePayload(steps, columns);
  assert.deepEqual(cleared[7], { key: 'v_cell3', value: "''", next: 8 });
  assert.equal(cleared[1].next, 9);
  steps[3].next = 6;
  assert.equal(releasePayload(steps, columns), steps);
});

it('keeps verbatim text only for exclusively appended arguments', () => {
  const name = ['name', 'out'];
  const input = ['name', 'word'];
  const items = [
    { kind: 'declare', name, value: ['text', ''] },
    { kind: 'assign', name, value: ['add', { left: name, right: input }] },
  ];
  const flow = {
    share: true,
    strings: new Set(),
    column: (terms) => terms.join(', '),
  };
  const terms = [
    ['text', "isn't"],
    ['text', '雪'],
  ];
  const suffix = verbatimInput(flow, items, 'word', terms);
  assert.equal(
    suffix.read((value) => value),
    "'isn''t', '雪'"
  );
  for (const use of [
    { kind: 'assign', name: input, value: ['text', 'changed'] },
    { kind: 'return', value: input },
    { kind: 'if', body: [items[1]] },
  ]) {
    assert.equal(
      verbatimInput(flow, [...items, use], 'word', terms),
      undefined
    );
  }
});

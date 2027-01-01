import assert from 'node:assert/strict';
import { mergeRecords } from '../../scripts/check-active-requirements-history.mjs';
import { it } from 'test-anywhere';
import {
  checkDiscussions,
  checkDiscussionRequirements,
  discussionRecords,
} from '../../scripts/check-merged-discussions.mjs';

it('pins merged PRs, issue closures and all four discussion collections', () => {
  assert.deepEqual(checkDiscussions(discussionRecords()), {
    issues: 53,
    issueComments: 10,
    pulls: 40,
    pullComments: 335,
    reviews: 18,
    inline: 27,
  });
  assert.throws(
    () => discussionRecords(''),
    /Changed #104 discussion archive/u
  );
});

it('rejects substitution of a referenced PR for the actual final closer', () => {
  const records = discussionRecords();
  const review = records.find(({ number }) => number === 91).inline;
  const removed = review.pop();
  assert.throws(
    () => checkDiscussions(records),
    /Incomplete #104 discussions/u
  );
  review.push(removed);
  const nix = records.find(({ number }) => number === 100);
  nix.closure.closer.number = 101;
  assert.throws(
    () => checkDiscussions(records),
    /Wrong closing PR for issue #100/u
  );
  assert.throws(
    () => checkDiscussions(records.filter(({ number }) => number !== 100)),
    /Incomplete #104/u
  );
});

it('requires each newly closed issue in the new group independently of H99.1', () => {
  const previous = mergeRecords().flatMap(({ issue, tasks }) =>
    Array.from({ length: tasks }, (_, i) => `H${issue}.${i + 1}`)
  );
  const ids = ['H83.1', 'H99.2', 'H100.1', 'H103.1'];
  const lines = (rows) => rows.map((id) => `- [ ] ${id} Check the report.`);
  const validate = (rows) => {
    const text = [
      '## UT-99.1 Previous checks',
      ...lines([...previous, 'H99.1']),
      '## UT-104.1 Discussion checks',
      ...lines(rows),
    ].join('\n');
    checkDiscussionRequirements(new Map([['REQUIREMENTS.md', text]]));
  };
  validate(ids);
  for (const id of ids) {
    assert.throws(
      () => validate(ids.filter((other) => other !== id)),
      /Missing historical requirements/u
    );
  }
  assert.throws(
    () => validate([...ids, 'H99.2']),
    /duplicate historical requirement/u
  );
});

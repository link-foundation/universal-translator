import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { it } from 'test-anywhere';
import {
  mergeRecords,
  checkHistory,
  issueSources,
} from '../../scripts/check-active-requirements-history.mjs';

it('pins every merged issue and its issue comments independently of checklist edits', () => {
  const records = mergeRecords();
  assert.equal(new Set(records.map(({ issue }) => issue)).size, 49);
  assert.equal(new Set(records.map(({ pr }) => pr)).size, 37);
  assert.equal(records.flatMap(({ comments }) => comments).length, 8);
  assert.equal(
    records.reduce((n, { tasks }) => n + tasks, 0),
    67
  );
  assert.throws(() => mergeRecords(''), /Changed #99 merge inventory/u);
});

it('checks issue titles, null bodies and comment identity as well as content', () => {
  const url =
    'https://github.com/link-foundation/universal-translator/issues/76';
  const item = { html_url: url, title: 'Languages', body: null };
  const reply = { html_url: `${url}#issuecomment-1`, body: 'Also Agda' };
  const read = (file) => {
    if (file === 'issues.jsonl.gz') {
      return [item];
    }
    if (file === 'issues-comments.jsonl.gz') {
      return [reply];
    }
    return [];
  };
  const text = ['Languages', null, 'Also Agda'];
  const sha256 = createHash('sha256')
    .update(JSON.stringify(text))
    .digest('hex');
  const records = [{ issue: 76, comments: [1], sha256 }];
  assert.deepEqual(issueSources(records, read).get(76), text);
  reply.html_url = `${url}#issuecomment-2`;
  assert.throws(
    () => issueSources(records, read),
    /changed archived issue #76/u
  );
  reply.html_url = `${url}#issuecomment-1`;
  reply.body = 'Changed';
  assert.throws(
    () => issueSources(records, read),
    /changed archived issue #76/u
  );
});

it('rejects omission, duplication or completion without repository evidence', () => {
  const records = [{ issue: 21, tasks: 2 }];
  const items = ['H21.1', 'H21.2', 'H99.1'].map((id) => ({
    line: `- [ ] ${id} Verify the example.`,
    file: 'REQUIREMENTS.md',
  }));
  checkHistory(records, items);
  assert.throws(
    () => checkHistory(records, items.slice(1)),
    /Missing historical requirements: H21.1/u
  );
  assert.throws(
    () => checkHistory(records, [...items, items[0]]),
    /duplicate historical requirement/u
  );
  items[1].line = '- [x] H21.2 Verified.';
  assert.throws(
    () => checkHistory(records, items),
    /requires an \[Evidence\]/u
  );
  items[1].line += ' [Evidence](does-not-exist.md)';
  assert.throws(
    () => checkHistory(records, items),
    /requires an \[Evidence\]/u
  );
  items[1].line =
    '- [x] H21.2 Verified. [Evidence](../js/tests/active-requirements.test.js)';
  checkHistory(records, items);
});

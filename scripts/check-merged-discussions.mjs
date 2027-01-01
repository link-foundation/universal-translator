#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import {
  checkHistory,
  mergeRecords,
} from './check-active-requirements-history.mjs';

const root = new URL('../', import.meta.url);
const history = new URL('dev/log/issues/104/pulls/105/history/', root);
// Pin the decompressed records so changing compression alone is harmless.
const snapshot =
  '0143a6f61eb931946de42e023e845b1bdd264a99e56c0d508ccfedca7ff3999f';
// H99.1 is the earlier process audit. H99.2 covers issue 99 itself.
const additions = [
  { issue: 83, tasks: 1 },
  { issue: 99, tasks: 2 },
  { issue: 100, tasks: 1 },
  { issue: 103, tasks: 1 },
];

export function discussionRecords(
  source = gunzipSync(readFileSync(new URL('threads.jsonl.gz', history)))
) {
  if (createHash('sha256').update(source).digest('hex') !== snapshot) {
    throw new Error(
      'Changed #104 discussion archive. Review the source records.'
    );
  }
  return source.toString().trimEnd().split('\n').map(JSON.parse);
}

function count(rows, field) {
  return rows.reduce((total, row) => total + row[field].length, 0);
}

export function checkDiscussions(records, previous = mergeRecords()) {
  const issues = records.filter((row) => row.closure);
  const pulls = records.filter((row) => row.merged_at);
  const expected = new Map(previous.map(({ issue, pr }) => [issue, pr]));
  for (const { issue } of additions) {
    expected.set(issue, 102);
  }
  const merged = new Map(pulls.map((pull) => [pull.number, pull.merged_at]));
  for (const {
    number,
    closure: { closer },
  } of issues) {
    if (
      expected.get(number) !== closer.number ||
      merged.get(closer.number) !== closer.mergedAt
    ) {
      throw new Error(`Wrong closing PR for issue #${number}`);
    }
    expected.delete(number);
  }
  if (expected.size || merged.size !== 40 || records.length !== 93) {
    throw new Error('Incomplete #104 issue or PR coverage');
  }
  const counts = {
    issues: issues.length,
    issueComments: count(issues, 'conversation'),
    pulls: pulls.length,
    pullComments: count(pulls, 'conversation'),
    reviews: count(pulls, 'reviews'),
    inline: count(pulls, 'inline'),
  };
  if (
    counts.issueComments !== 10 ||
    counts.pullComments !== 335 ||
    counts.reviews !== 18 ||
    counts.inline !== 27
  ) {
    throw new Error(`Incomplete #104 discussions: ${JSON.stringify(counts)}`);
  }
  return counts;
}

function requirementFiles() {
  const files = new Map();
  for (const file of [
    'REQUIREMENTS.md',
    'requirements-archive/UT-99.1.md',
    'requirements-archive/UT-104.1.md',
  ]) {
    const url = new URL(`docs/${file}`, root);
    if (existsSync(url)) {
      files.set(file, readFileSync(url, 'utf8'));
    }
  }
  return files;
}

export function checkDiscussionRequirements(files = requirementFiles()) {
  const items = [];
  const addedIds = additions.map(({ issue, tasks }) => `H${issue}.${tasks}`);
  for (const [file, text] of files) {
    let group;
    for (const line of text.split(/\r?\n/u)) {
      if (line.startsWith('## ')) {
        group = line.split(' ')[1];
      }
      const id = /^- \[[ xX]\] (H\d+\.\d+) /u.exec(line)?.[1];
      if (id && group === (addedIds.includes(id) ? 'UT-104.1' : 'UT-99.1')) {
        items.push({ line, file });
      }
    }
  }
  checkHistory([...mergeRecords(), ...additions], items);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const counts = checkDiscussions(discussionRecords());
  checkDiscussionRequirements();
  console.log('Verified #104 merged discussions', counts);
}

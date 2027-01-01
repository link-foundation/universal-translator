// The reviewed #99 snapshot is independent of the current open/closed state
// of the checklist. Editing a checklist cannot shrink its expected scope.
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const root = new URL('../', import.meta.url);
const history = new URL('dev/log/issues/99/pulls/102/history/', root);
const archive = new URL('dev/log/issues/89/pulls/91/', root);
const snapshot =
  '6f48dde992669aa43fe4639bc10ceed33d016ebf76c897bb5700892f281fd155';
const digest = (data) => createHash('sha256').update(data).digest('hex');

export function mergeRecords(
  source = readFileSync(new URL('merges.jsonl', history), 'utf8')
) {
  if (digest(source.replaceAll('\r\n', '\n')) !== snapshot) {
    throw new Error(
      'Changed #99 merge inventory. Review the GitHub closing events and source records.'
    );
  }
  return source.trimEnd().split(/\r?\n/u).map(JSON.parse);
}

function readArchive(name) {
  const bytes = readFileSync(new URL(name, archive));
  if (name.endsWith('.gz')) {
    return gunzipSync(bytes)
      .toString('utf8')
      .trimEnd()
      .split('\n')
      .map(JSON.parse);
  }
  return JSON.parse(bytes);
}

// The earlier archive includes issue comments on PRs too. Match full URLs
// to prevent a PR discussion from standing in for an issue comment.
export function issueSources(records, read = readArchive) {
  const issues = read('issues.jsonl.gz');
  const comments = read('issues-comments.jsonl.gz');
  for (const id of [89, 97, 98]) {
    issues.unshift(read(`issue-${id}.json`));
    comments.unshift(...read(`issues-${id}-comments.json`));
  }
  const source = new Map();
  for (const record of records) {
    const url = `https://github.com/link-foundation/universal-translator/issues/${record.issue}`;
    const item = issues.find((row) => row.html_url === url);
    const replies = record.comments.map((id) =>
      comments.find((row) => row.html_url === `${url}#issuecomment-${id}`)
    );
    const text = [item?.title, item?.body, ...replies.map((row) => row?.body)];
    if (
      !item ||
      replies.some((row) => !row) ||
      digest(JSON.stringify(text)) !== record.sha256
    ) {
      throw new Error(
        `Missing or changed archived issue #${record.issue} or comment`
      );
    }
    source.set(record.issue, text);
  }
  return source;
}

function hasEvidence(line, file) {
  const [, path] = /\[Evidence\]\(([^\s)#]+)(?:#[^)]*)?\)/u.exec(line) ?? [];
  if (!path) {
    return false;
  }
  const url = new URL(path, new URL(`docs/${file}`, root));
  if (!url.href.startsWith(root.href)) {
    return false;
  }
  const entry = statSync(url, { throwIfNoEntry: false });
  return entry?.isFile() && entry.size > 0;
}

export function checkHistory(records, items) {
  const missing = new Set(['H99.1']);
  for (const { issue, tasks } of records) {
    for (let n = 1; n <= tasks; n++) {
      missing.add(`H${issue}.${n}`);
    }
  }
  for (const { line, file } of items) {
    const [, state, id] = /^- \[([ xX])\] (H\d+\.\d+) \S/u.exec(line) ?? [];
    if (!missing.delete(id)) {
      throw new Error(
        `Unexpected or duplicate historical requirement in docs/${file}: ${line}`
      );
    }
    if (state !== ' ' && !hasEvidence(line, file)) {
      throw new Error(
        `${id} requires an [Evidence] link to a nonempty repository file`
      );
    }
  }
  if (missing.size) {
    throw new Error(
      `Missing historical requirements: ${[...missing].join(', ')}`
    );
  }
}

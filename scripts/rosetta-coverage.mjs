import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

// eslint-disable-next-line local/no-changelog-comments -- The date identifies the input dataset on disk.
export const auditDate = '2026-12-18';

// These are observations from published-examples.mjs, never conformance results.
// Prefer a paired output match to weaker evidence from another example.
const stages = new Map([
  ['exact', 'published output matched, independent verification needed'],
  ['trailing-newline', 'published output differs by one newline'],
  ['candidate', 'possible output match without a known pairing'],
  ['mismatch', 'published output mismatch'],
  ['unpaired', 'no matching published output'],
  ['changed', 'translation changed observed output'],
  ['observe', 'observation failed'],
  ['meaning', 'equivalence check failed'],
  ['translate', 'translation failed'],
  ['size', 'examples exceed probe limits'],
]);

export function exampleDiagnosis(task, paired, unpaired) {
  if (
    !paired?.sha1 ||
    paired.sha1 !== unpaired?.sha1 ||
    (task.sha1 && task.sha1 !== paired.sha1) ||
    [paired, unpaired].some(
      ({ pageid, revision }) =>
        pageid !== task.pageid || revision !== task.revision
    )
  ) {
    return 'no matching audit for this revision';
  }
  const observed = new Set(
    [...paired.examples, ...unpaired.examples].map(({ stage }) => stage)
  );
  for (const [stage, label] of stages) {
    if (observed.has(stage)) {
      return label;
    }
  }
  return observed.size ? 'unknown observation' : 'no recognized example';
}

async function audit(name) {
  const url = new URL(
    `../docs/case-studies/issue-57/data/${auditDate}/${name}.jsonl.gz`,
    import.meta.url
  );
  const records = new Map();
  for (const line of gunzipSync(await readFile(url))
    .toString()
    .trim()
    .split('\n')) {
    const record = JSON.parse(line);
    records.set(record.pageid, record);
  }
  return records;
}

export async function exampleDiagnoses(tasks) {
  const paired = await audit('published');
  const unpaired = await audit('unpaired');
  return new Map(
    tasks.map((task) => [
      task.pageid,
      exampleDiagnosis(
        task,
        paired.get(task.pageid),
        unpaired.get(task.pageid)
      ),
    ])
  );
}

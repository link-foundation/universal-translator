import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import seconds from './rosetta-priority-seconds.json' with { type: 'json' };

// eslint-disable-next-line local/no-changelog-comments -- The date identifies the input dataset on disk.
export const auditDate = '2026-12-18';
export const priorityLanguages = ['python', 'javascript', 'rust', 'go'];

function listedEditions(languages, naturalLanguages) {
  return new Set([
    ...languages.flatMap(({ id, versions = [] }) => [
      id,
      ...versions.map(
        ({ version, default: isDefault }) =>
          `${id}@${version}${isDefault ? ' (default)' : ''}`
      ),
    ]),
    ...naturalLanguages.map(({ id }) => id),
  ]);
}

export function checkTargetEditions(
  languageListing,
  naturalListing,
  { languages, naturalLanguages }
) {
  const javascript = listedEditions(languageListing, naturalListing);
  const rust = listedEditions(languages, naturalLanguages);
  const differences = [];
  for (const [actual, expected, name] of [
    [rust, javascript, 'Rust'],
    [javascript, rust, 'JavaScript'],
  ]) {
    const missing = [...expected].filter((id) => !actual.has(id));
    if (missing.length) {
      differences.push(`missing in ${name}: ${missing.join(', ')}`);
    }
  }
  if (differences.length) {
    throw new Error(`Rosetta Code target mismatch (${differences.join('; ')})`);
  }
}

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

function matchingExamples(task, paired, unpaired) {
  if (
    !paired?.sha1 ||
    paired.sha1 !== unpaired?.sha1 ||
    (task.sha1 && task.sha1 !== paired.sha1) ||
    [paired, unpaired].some(
      ({ pageid, revision }) =>
        pageid !== task.pageid || revision !== task.revision
    )
  ) {
    return undefined;
  }
  return [...paired.examples, ...unpaired.examples];
}

function diagnosis(examples) {
  if (!examples) {
    return 'no matching audit for this revision';
  }
  const observed = new Set(examples.map(({ stage }) => stage));
  for (const [stage, label] of stages) {
    if (observed.has(stage)) {
      return label;
    }
  }
  return observed.size ? 'unknown observation' : 'no recognized example';
}

export function exampleDiagnosis(task, paired, unpaired) {
  return diagnosis(matchingExamples(task, paired, unpaired));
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
    if (records.has(record.pageid)) {
      throw new Error(`Duplicate ${name} observation for ${record.pageid}`);
    }
    records.set(record.pageid, record);
  }
  return records;
}

// Count a task once per source language and stage, even when it contains
// multiple programs or appears in both audits. Observation can fail after
// equivalence, and a candidate without a paired oracle is never exact.
export function publishedCoverage(tasks, paired, unpaired) {
  const diagnoses = new Map();
  const languages = new Map();
  const review = new Set();
  let matched = 0;
  for (const task of tasks) {
    const examples = matchingExamples(
      task,
      paired.get(task.pageid),
      unpaired.get(task.pageid)
    );
    diagnoses.set(task.pageid, diagnosis(examples));
    if (!examples) {
      continue;
    }
    matched++;
    // These observations offer leads for a human reviewer, never an oracle.
    if (
      examples.some(({ stage }) =>
        ['exact', 'trailing-newline', 'candidate'].includes(stage)
      )
    ) {
      review.add(task.pageid);
    }
    const seen = new Map();
    for (const { id, stage } of examples) {
      if (!seen.has(id)) {
        seen.set(id, new Set());
      }
      seen.get(id).add(stage);
    }
    for (const [id, observations] of seen) {
      const row = languages.get(id) ?? {
        available: 0,
        translated: 0,
        equivalent: 0,
        observed: 0,
        exact: 0,
      };
      row.available++;
      const reached = [...observations].filter((stage) => stages.has(stage));
      if (reached.some((stage) => !['size', 'translate'].includes(stage))) {
        row.translated++;
      }
      if (
        reached.some(
          (stage) => !['size', 'translate', 'meaning'].includes(stage)
        )
      ) {
        row.equivalent++;
      }
      if (
        reached.some((stage) =>
          [
            'exact',
            'mismatch',
            'candidate',
            'unpaired',
            'trailing-newline',
          ].includes(stage)
        )
      ) {
        row.observed++;
      }
      if (observations.has('exact')) {
        row.exact++;
      }
      languages.set(id, row);
    }
  }
  return { diagnoses, languages, matched, review };
}

export async function publishedAudit(tasks) {
  return publishedCoverage(
    tasks,
    await audit('published'),
    await audit('unpaired')
  );
}

export async function exampleDiagnoses(tasks) {
  return (await publishedAudit(tasks)).diagnoses;
}

function table(columns, rows) {
  const widths = columns.map((name, i) =>
    Math.max(name.length, ...rows.map((row) => String(row[i]).length))
  );
  return [columns, ...rows].map(([label, ...cells]) =>
    [
      label.padEnd(widths[0]),
      ...cells.map((n, i) => String(n).padStart(widths[i + 1])),
    ].join('  ')
  );
}

export function publishedReport({ languages, matched }, total, ids) {
  const ordered = [...new Set([...priorityLanguages, ...ids])];
  return [
    `Published sources on ${auditDate} (${matched}/${total} matching revisions, JavaScript engine)`,
    'Tasks with at least one recognized program per source language.',
    'Translated to JS → equivalent → same observed output → exact paired output.',
    'These observations do not verify native behavior or count toward the bar.',
    ...table(
      [
        'Source',
        'Available',
        'Translated',
        'Equivalent',
        'Same output',
        'Exact',
      ],
      ordered.map((id) => {
        const row = languages.get(id);
        return [
          id,
          row?.available ?? 0,
          row?.translated ?? 0,
          row?.equivalent ?? 0,
          row?.observed ?? 0,
          row?.exact ?? 0,
        ];
      })
    ),
  ];
}

// The verifier supplies structured results. Do not infer the affected
// language from the text of a compiler error or a task title.
export function verificationCounts() {
  const totals = new Map();
  const directions = new Map();
  function task() {
    const failures = new Map();
    function record(target, stage, passed, pair) {
      if (pair) {
        const row = directions.get(pair) ?? { passed: 0, checked: 0 };
        row.checked++;
        if (passed) {
          row.passed++;
        }
        directions.set(pair, row);
      }
      if (!totals.has(target)) {
        totals.set(target, { tasks: 0, passed: 0, failed: new Map() });
      }
      if (!failures.has(target)) {
        failures.set(target, new Set());
      }
      if (!passed) {
        failures.get(target).add(stage);
      }
    }
    function finish() {
      for (const [id, stages] of failures) {
        const row = totals.get(id);
        row.tasks++;
        if (!stages.size) {
          row.passed++;
        }
        for (const stage of stages) {
          row.failed.set(stage, (row.failed.get(stage) ?? 0) + 1);
        }
      }
    }
    return { record, finish };
  }
  function summary() {
    if (!totals.size) {
      return [];
    }
    return [
      'Tasks passing all checks for each profile in this run',
      ...table(
        ['Profile', 'Passed', 'Checked', 'Failed'],
        [...totals].map(([id, row]) => [
          id,
          row.passed,
          row.tasks,
          row.tasks - row.passed,
        ])
      ),
      ...(directions.size
        ? table(
            ['Engine / direction', 'Passed', 'Checked', 'Failed'],
            [...directions].map(([pair, { passed, checked }]) => [
              pair,
              passed,
              checked,
              checked - passed,
            ])
          )
        : []),
      ...[...totals].flatMap(([id, row]) =>
        [...row.failed].map(
          ([stage, n]) => `  ${id} / ${stage} failed on ${n} task(s)`
        )
      ),
    ];
  }
  return { task, summary };
}

export function progressBar(done, total, label) {
  const fraction = total ? done / total : 0;
  const filled = Math.floor(30 * fraction);
  const bar = '#'.repeat(filled) + '-'.repeat(30 - filled);
  return `[${bar}] ${done}/${total} ${label} (${(Math.floor(1000 * fraction) / 10).toFixed(1)}%)`;
}

function shardSpec(tasks, shard = '1/1') {
  const [, position, total] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(shard) ?? [];
  const index = Number(position);
  const count = Number(total);
  if (!position || index > count || count > tasks.length) {
    throw new Error(
      `Invalid Rosetta Code shard ${shard}. Use INDEX/COUNT with 1 <= INDEX <= COUNT <= ${tasks.length}.`
    );
  }
  return { index, count };
}

export function selectTaskShard(tasks, shard) {
  const { index, count } = shardSpec(tasks, shard);
  return tasks.filter((_, offset) => offset % count === index - 1);
}

export function selectIntegerTasks(tasks, groups, group) {
  const members = ['all', 'rosetta'].includes(group)
    ? Object.values(groups).flat()
    : Object.hasOwn(groups, group) && groups[group];
  if (!members?.length) {
    throw new Error(`Unknown or empty integer group ${group}`);
  }
  const ids = new Set(members.map(({ pageid }) => pageid));
  const selected = tasks.filter(({ pageid }) => ids.has(pageid));
  if (selected.length !== members.length) {
    throw new Error(`Duplicate or unpinned integer task in ${group}`);
  }
  return selected;
}

// New cases initially cost about as much as an ordinary hosted probe.
export const prioritySeconds = ({ pageid }) => seconds[pageid] ?? 50;

export function selectPriorityShard(tasks, shard) {
  const { index, count } = shardSpec(tasks, shard);
  if (count === 1) {
    return tasks;
  }
  // Place the longest probes first on the least loaded runner. Retain the
  // catalog order within each job, including for newly added pages.
  const loads = Array(count).fill(0);
  const selected = new Set();
  const byCost = [...tasks].sort(
    (a, b) => prioritySeconds(b) - prioritySeconds(a)
  );
  for (const task of byCost) {
    const runner = loads.indexOf(Math.min(...loads));
    loads[runner] += prioritySeconds(task);
    if (runner === index - 1) {
      selected.add(task);
    }
  }
  return tasks.filter((task) => selected.has(task));
}

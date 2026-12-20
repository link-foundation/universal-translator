// Run after cache-pinned-revisions.mjs. Never execute published programs.
// node --max-old-space-size=96 experiments/issue-57-session/published-readers.mjs
import { createHash } from 'node:crypto';
import { createTranslator } from '../../js/src/index.js';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { publishedExamples } from '../../scripts/rosetta-code.mjs';
import { cachedRevision } from './cache-pinned-revisions.mjs';

const translator = createTranslator();
const languages = new Set(['python', 'javascript', 'rust', 'go']);
const digest = createHash('sha256');
const report = {};
const tasks = await readCatalog();

// Bucket diagnostics by punctuation and keyword, never copy source lines.
function reason(error) {
  const message = error.message.replace(/ \(line .*$/su, '');
  const match =
    /^(Unexpected character|Unexpected|Expected a name but found|Expected "(?:[^"]{1,4})" but found) "(.*)"( after statement| in expression)?$/su.exec(
      message
    );
  if (!match) {
    return (
      /^(Unterminated|Unexpected|Expected|Unsupported)\b/u.exec(message)?.[1] ??
      error.name
    );
  }
  const [, prefix, token, where = ''] = match;
  const keep =
    /^[^\p{L}\p{N}\s_]{1,3}$/u.test(token) ||
    [
      'in',
      'for',
      'if',
      'return',
      'fn',
      'crate',
      'end',
      'else',
      'throw',
    ].includes(token);
  return `${prefix} ${JSON.stringify(keep ? token : 'word')}${where}`;
}

function collect(info, source, id, key, sample) {
  let stage = 'read';
  let error;
  try {
    translator.toMeta(source, id);
  } catch (failure) {
    stage = 'failed';
    error = reason(failure);
  }
  digest.update(JSON.stringify([key, id, source, stage]));
  if (process.argv.includes('--trace')) {
    console.error(JSON.stringify([key, id, stage, error]));
  }
  info[stage] += 1;
  if (sample) {
    info.sample[stage] += 1;
  }
  if (error) {
    info.errors[error] = (info.errors[error] ?? 0) + 1;
  }
  return stage === 'read';
}

for (const [index, task] of tasks.entries()) {
  const { wikitext } = await cachedRevision(task);
  const seen = new Set();
  const read = new Set();
  let block = 0;
  for (const { id, source, stdout } of publishedExamples(wikitext, {
    includeUnpaired: true,
  })) {
    if (!languages.has(id)) {
      continue;
    }
    const info = (report[id] ??= {
      pages: 0,
      pagesRead: 0,
      paired: 0,
      read: 0,
      failed: 0,
      sample: { read: 0, failed: 0 },
      errors: {},
    });
    if (stdout !== undefined) {
      info.paired += 1;
    }
    seen.add(id);
    // Also reproduce the original 710-page probe with its two size caps.
    const sample =
      index < 710 && source.length <= 32768 && source.split('\n').length <= 400;
    if (
      collect(info, source, id, [task.pageid, task.revision, block++], sample)
    ) {
      read.add(id);
    }
  }
  for (const id of seen) {
    report[id].pages += 1;
  }
  for (const id of read) {
    report[id].pagesRead += 1;
  }
}
for (const info of Object.values(report)) {
  info.errors = Object.fromEntries(
    Object.entries(info.errors).sort((a, b) => b[1] - a[1])
  );
}
console.log(
  JSON.stringify(
    {
      engine: 'javascript',
      stage: 'toMeta',
      pages: tasks.length,
      sha256: digest.digest('hex'),
      report,
    },
    null,
    2
  )
);

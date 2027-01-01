#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { retryRead } from './github-api.mjs';

const api = 'https://rosettacode.org/w/api.php';
const catalogFile = new URL(
  '../docs/case-studies/issue-57/data/task-catalog.jsonl',
  import.meta.url
);
export const taskCategories = ['Programming_Tasks', 'Draft_Programming_Tasks'];
const positiveInteger = (value) => Number.isSafeInteger(value) && value > 0;

export class CatalogChallenge extends Error {}

function request(parameters, fetchResponse = fetch) {
  return retryRead(() => readResponse(parameters, fetchResponse));
}

async function readResponse(parameters, fetchResponse) {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    maxlag: '5',
    ...parameters,
  });
  const response = await fetchResponse(`${api}?${query}`, {
    headers: {
      'user-agent':
        'universal-translator-rosetta-conformance/1.0 (+https://github.com/link-foundation/universal-translator/issues/57)',
    },
    signal: AbortSignal.timeout(30_000),
  });
  const subject =
    parameters.gcmtitle ??
    parameters.cmtitle ??
    parameters.pageids ??
    `revisions ${parameters.revids}`;
  if (!response.ok) {
    const detail = `Could not verify ${subject}: Rosetta Code returned HTTP ${response.status}`;
    if (
      response.status === 403 &&
      response.headers.get('cf-mitigated') === 'challenge'
    ) {
      throw new CatalogChallenge(`${detail} (Cloudflare challenge)`);
    }
    throw new Error(detail);
  }
  const body = await response.json();
  if (body.error) {
    throw new Error(
      `Rosetta Code returned ${body.error.code}: ${body.error.info}`
    );
  }
  // A partial result can match every pinned row while omitting new tasks.
  for (const field of ['errors', 'warnings']) {
    const diagnostics = body[field];
    if (diagnostics && Object.keys(diagnostics).length) {
      throw new Error(
        `Rosetta Code returned ${field} for ${subject}: ${JSON.stringify(diagnostics)}`
      );
    }
  }
  return body;
}

function categoryParameters(title, revisions) {
  return revisions
    ? {
        generator: 'categorymembers',
        gcmtitle: title,
        gcmnamespace: '0',
        gcmtype: 'page',
        gcmlimit: '500',
        prop: 'revisions',
        rvprop: 'ids',
      }
    : {
        list: 'categorymembers',
        cmtitle: title,
        cmnamespace: '0',
        cmtype: 'page',
        cmlimit: '500',
      };
}

function recordPage(tasks, membership, page, category, revisions) {
  const { pageid, title } = page;
  const revision = page.revisions?.[0]?.revid;
  const task = tasks.get(pageid);
  if (
    page.ns !== 0 ||
    !positiveInteger(pageid) ||
    typeof title !== 'string' ||
    !title.trim() ||
    (revisions && !positiveInteger(revision)) ||
    membership.has(pageid) ||
    (task && (task.title !== title || task.revision !== revision))
  ) {
    throw new Error(
      `Invalid or changing page ${pageid} in Category:${category}`
    );
  }
  membership.add(pageid);
  if (task) {
    task.categories.push(category);
  } else {
    tasks.set(pageid, { pageid, title, revision, categories: [category] });
  }
}

function categoryPages(result, title, revisions) {
  const pages = revisions ? result.query?.pages : result.query?.categorymembers;
  if (!Array.isArray(pages) || !pages.length) {
    throw new Error(`Missing pages for ${title}`);
  }
  return pages;
}

export async function fetchCatalog(
  get = request,
  { revisions = true, onBatch } = {}
) {
  const tasks = new Map();
  for (const category of taskCategories) {
    const membership = new Set();
    const continuations = new Set();
    const cmtitle = `Category:${category}`;
    const parameters = categoryParameters(cmtitle, revisions);
    let continuation = {};
    do {
      const result = await get({ ...parameters, ...continuation });
      const pages = categoryPages(result, cmtitle, revisions);
      for (const page of pages) {
        recordPage(tasks, membership, page, category, revisions);
      }
      continuation = result.continue;
      if (continuation !== undefined) {
        const key = revisions ? 'gcmcontinue' : 'cmcontinue';
        const token = continuation?.[key];
        if (
          typeof token !== 'string' ||
          !token.trim() ||
          continuations.has(token) ||
          Object.keys(continuation).some(
            (name) => name !== key && name !== 'continue'
          )
        ) {
          throw new Error(`Invalid or repeated continuation for ${cmtitle}`);
        }
        continuations.add(token);
      }
      onBatch?.(category, tasks, !continuation);
    } while (continuation);
  }
  return [...tasks.values()].sort((a, b) => a.pageid - b.pageid);
}

export function parseCatalog(text) {
  const pages = text
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  const counts = new Map(taskCategories.map((name) => [name, 0]));
  const titles = new Set();
  let lastId = 0;
  for (const { pageid, title, revision, categories } of pages) {
    if (
      !positiveInteger(pageid) ||
      pageid <= lastId ||
      !positiveInteger(revision) ||
      typeof title !== 'string' ||
      !title.trim() ||
      titles.has(title) ||
      !Array.isArray(categories) ||
      !categories.length ||
      categories.join() !==
        taskCategories.filter((name) => categories.includes(name)).join()
    ) {
      throw new Error(`Invalid catalog row for page ${pageid}`);
    }
    lastId = pageid;
    titles.add(title);
    for (const category of categories) {
      counts.set(category, counts.get(category) + 1);
    }
  }
  if ([...counts.values()].includes(0)) {
    throw new Error('Rosetta Code catalog must cover both task categories');
  }
  return pages;
}

export const readCatalog = async () =>
  parseCatalog(await readFile(catalogFile, 'utf8'));

function verifiedRevision(task, page) {
  const [revision, extra] = page?.revisions ?? [];
  const slot = revision?.slots?.main;
  if (
    page?.ns !== 0 ||
    extra !== undefined ||
    revision?.revid !== task.revision ||
    slot?.contentmodel !== 'wikitext' ||
    typeof slot.content !== 'string' ||
    createHash('sha1').update(slot.content).digest('hex') !== revision.sha1
  ) {
    throw new Error(
      `Missing or invalid content for page ${task.pageid}, revision ${task.revision}`
    );
  }
  return { ...task, sha1: revision.sha1, wikitext: slot.content };
}

// Fetch historical text without resolving titles to their latest revisions.
// Bound each response and give the server time before the next request.
export async function* fetchPinnedRevisions(tasks, get = request) {
  const batchSize = 10;
  for (let offset = 0; offset < tasks.length; offset += batchSize) {
    const batch = tasks.slice(offset, offset + batchSize);
    const response = await get({
      prop: 'revisions',
      revids: batch.map(({ revision }) => revision).join('|'),
      rvprop: 'ids|sha1|content',
      rvslots: 'main',
    });
    const pages = response.query?.pages ?? [];
    const byId = new Map(pages.map((page) => [page.pageid, page]));
    for (const task of batch) {
      yield verifiedRevision(task, byId.get(task.pageid));
    }
    if (get === request && offset + batchSize < tasks.length) {
      await delay(500);
    }
  }
}

function catalogChanges(pinned, live) {
  const pinnedById = new Map(pinned.map((row) => [row.pageid, row]));
  const liveById = new Map(live.map((row) => [row.pageid, row]));
  const removed = pinned.filter(({ pageid }) => !liveById.has(pageid));
  const added = live.filter(({ pageid }) => !pinnedById.has(pageid));
  const changed = live.filter(({ pageid, title, categories }) => {
    const previous = pinnedById.get(pageid);
    return (
      previous &&
      (previous.title !== title ||
        previous.categories.join() !== categories.join())
    );
  });
  return { removed, added, changed };
}

export function catalogDrift(pinned, live) {
  const { removed, added, changed } = catalogChanges(pinned, live);
  return [
    ...removed.map(({ title }) => `removed: ${title}`),
    ...added.map(({ title }) => `added: ${title}`),
    ...changed.map(({ title }) => `changed title or categories: ${title}`),
  ];
}

// Only query revisions after a complete membership scan. Limit diagnostics to
// one MediaWiki batch, and keep the original failure if the lookup fails.
async function reviewRows(pinned, live, fetchResponse) {
  const { added, changed } = catalogChanges(pinned, live);
  const tasks = [...added, ...changed].sort((a, b) => a.pageid - b.pageid);
  if (!tasks.length) {
    return '';
  }
  const batch = tasks.slice(0, 50);
  try {
    const result = await request(
      {
        pageids: batch.map(({ pageid }) => pageid).join('|'),
        prop: 'revisions',
        rvprop: 'ids',
      },
      fetchResponse
    );
    const rows = batch.map(({ pageid, title, categories }) => {
      const page = result.query.pages.find((item) => item.pageid === pageid);
      const revision = page?.revisions?.[0]?.revid;
      if (
        page?.ns !== 0 ||
        page.title !== title ||
        !positiveInteger(revision)
      ) {
        throw new Error(`Missing or changing page ${pageid}`);
      }
      return JSON.stringify({ pageid, title, revision, categories });
    });
    return `\nCatalog rows to review (${rows.length} of ${tasks.length}):\n${rows.join('\n')}`;
  } catch (error) {
    return `\nCould not retrieve revision IDs: ${error.message}`;
  }
}

export async function checkCatalog(
  pinned,
  { fetchResponse = fetch, allowChallenge = false, verbose = false } = {}
) {
  // A challenge on a later request must not erase drift already observed.
  // Only a complete category can establish that a pinned page disappeared.
  let observed = new Map();
  const complete = new Set();
  let live;
  try {
    live = await fetchCatalog(
      (parameters) => request(parameters, fetchResponse),
      {
        revisions: false,
        onBatch(category, tasks, done) {
          observed = tasks;
          if (done) {
            complete.add(category);
          }
        },
      }
    );
  } catch (error) {
    if (!(error instanceof CatalogChallenge)) {
      throw error;
    }
    const known = pinned
      .map((row) => ({
        ...row,
        categories: row.categories.filter(
          (category) =>
            complete.has(category) ||
            observed.get(row.pageid)?.categories.includes(category)
        ),
      }))
      .filter((row) => row.categories.length || observed.has(row.pageid));
    const drift = catalogDrift(known, [...observed.values()]);
    if (drift.length) {
      throw new Error(
        `${error.message}. Drift already observed before the challenge. Refresh the Rosetta Code snapshot and review its task contracts:\n${drift.join('\n')}`,
        { cause: error }
      );
    }
    if (allowChallenge) {
      return {
        skipped: true,
        message: `Skipped live Rosetta Code membership verification. ${error.message}.`,
      };
    }
    throw new Error(
      `${error.message}. Ask a Rosetta Code site administrator to allow read-only GitHub Actions runner requests to /w/api.php for list=categorymembers in the programming and draft task categories, then rerun the Checks and release workflow.`,
      { cause: error }
    );
  }
  const changes = catalogDrift(pinned, live);
  if (changes.length) {
    const details = verbose
      ? await reviewRows(pinned, live, fetchResponse)
      : '';
    throw new Error(
      `Refresh the Rosetta Code snapshot and review its task contracts:\n${changes.join('\n')}${details}`
    );
  }
  return {
    skipped: false,
    message: `Verified membership of ${pinned.length} Rosetta Code tasks`,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command] = process.argv.slice(2);
  if (command === 'snapshot') {
    const tasks = await fetchCatalog();
    const text = `${tasks.map((row) => JSON.stringify(row)).join('\n')}\n`;
    parseCatalog(text);
    const temporary = new URL(
      `${catalogFile.pathname}.${process.pid}.tmp`,
      catalogFile
    );
    await writeFile(temporary, text, { flag: 'wx' });
    await rename(temporary, catalogFile);
    console.log(`Pinned ${tasks.length} Rosetta Code tasks`);
  } else if (command === 'check') {
    const { skipped, message } = await checkCatalog(await readCatalog(), {
      allowChallenge: process.env.ROSETTA_ALLOW_CLOUDFLARE_CHALLENGE === 'true',
      verbose: process.env.ROSETTA_VERBOSE === '1',
    });
    if (skipped) {
      console.warn(`::warning::${message}`);
    } else {
      console.log(message);
    }
  } else {
    throw new Error('Usage: node scripts/rosetta-catalog.mjs snapshot|check');
  }
}

// Public documents propose paths, never executable code. Every proposal
// must survive a target read-back and an independent experiment.
import {
  readLookup,
  lookupOf,
  lookupProgram,
  validPath,
  writeLookup,
} from './lookup.js';
import { catalog } from './catalog.js';
import { searchPublic } from './search.js';

const ignored = new Set(
  'a an of how is do what which the my your get does i to from can has have in on for'.split(
    ' '
  )
);
function terms(text) {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter(
      (term) => !ignored.has(term)
    )
  );
}

const hints = Object.entries(catalog.signals).flatMap(([path, labels]) =>
  labels.map((label) => [path, label.toLowerCase()])
);

function paths(text) {
  const found = new Set();
  const lower = text.toLowerCase();
  for (const [path, hint] of hints) {
    if (lower.includes(hint)) {
      found.add(path);
    }
  }
  // Keep the complete chain. A prefix can name a different property,
  // and rejecting individual components must never shorten the path.
  const chain = /\b[a-z]\w*(?:\.\w+|\[[^\]\n]*\])+/giu;
  const key = /\[(["'])([a-z][a-z0-9]*)\1\]/giu;
  for (const [match] of text.matchAll(chain)) {
    const path = match.replaceAll(key, '.$2');
    if (validPath(path)) {
      found.add(path);
    }
    if (found.size >= 16) {
      break;
    }
  }
  return found;
}

function proposals(question, to, evidence) {
  const wanted = terms(question);
  const target = to.split('@')[0];
  const candidates = [];
  for (const item of evidence.slice(0, 40)) {
    if (typeof item.text !== 'string') {
      continue;
    }
    const text = item.text
      .slice(0, 8192)
      .replaceAll('&quot;', '"')
      .replaceAll('&#39;', "'");
    const words = terms(text);
    const relevant = [...wanted].filter((word) => words.has(word));
    if (!relevant.length) {
      continue;
    }
    for (const path of paths(text)) {
      const direct = path
        .toLowerCase()
        .split('.')
        .filter((word) => wanted.has(word)).length;
      const relevance =
        direct * 4 + relevant.length + Number(words.has(target));
      const votes = Number.isFinite(item.votes) ? item.votes : 0;
      candidates.push({
        path,
        url: item.url,
        relevance,
        votes,
        accepted: item.accepted === true,
      });
    }
  }
  candidates.sort(
    (a, b) =>
      b.relevance - a.relevance ||
      b.votes - a.votes ||
      Number(b.accepted) - Number(a.accepted) ||
      a.path.length - b.path.length
  );
  const unique = new Map();
  for (const entry of candidates) {
    if (!unique.has(entry.path)) {
      unique.set(entry.path, entry);
    }
  }
  return [...unique.values()].slice(0, 32);
}

function ownValue(object, key) {
  // Avoid inherited properties and accessor calls while testing candidates.
  if (object === null || typeof object !== 'object') {
    return undefined;
  }
  return Object.getOwnPropertyDescriptor(object, key)?.value;
}

function accepts(path, examples) {
  const names = path.split('.');
  return examples.every(
    ({ data, expected }) =>
      expected !== undefined &&
      Object.is(names.reduce(ownValue, data), expected)
  );
}

async function experiment(candidate, to, { examples, verify, api }) {
  const { path } = candidate;
  const code = writeLookup(
    lookupOf(lookupProgram(path)),
    to,
    api ?? (examples.length ? 'model' : 'auto')
  );
  const meta = readLookup(code, to);
  const parsed = lookupOf(meta);
  if (parsed?.path !== path || !accepts(parsed.path, examples)) {
    return undefined;
  }
  const result = { code, meta, path };
  if (verify && (await verify(result)) !== true) {
    return undefined;
  }
  return result;
}

export async function discoverQuestion(question, to, options = {}) {
  const {
    examples = [],
    verify,
    publicSearch,
    signal,
    evidence = [],
    fetch,
    api,
  } = options;
  if (
    (!examples.length || (api && api !== 'model')) &&
    typeof verify !== 'function'
  ) {
    throw new Error(
      'Provide model examples or an independent verifier for the target API'
    );
  }
  const attempts = [];
  const errors = [];
  const tried = new Set();
  const test = async (candidates) => {
    for (const candidate of candidates) {
      signal?.throwIfAborted();
      if (tried.has(candidate.path)) {
        continue;
      }
      tried.add(candidate.path);
      try {
        const answer = await experiment(candidate, to, {
          examples,
          verify,
          api,
        });
        attempts.push({ ...candidate, passed: Boolean(answer) });
        if (answer) {
          return { ...answer, attempts, errors };
        }
      } catch (error) {
        attempts.push({ ...candidate, passed: false, reason: error.message });
      }
    }
    return undefined;
  };
  const known = lookupOf(readLookup(question, options.from ?? 'english'));
  const local = await test([
    ...(known ? [{ path: known.path }] : []),
    ...proposals(question, to, evidence),
  ]);
  if (local) {
    return local;
  }
  if (publicSearch) {
    const remote = await searchPublic(publicSearch, fetch, signal);
    signal?.throwIfAborted();
    errors.push(...remote.errors);
    const answer = await test(proposals(question, to, remote.evidence));
    if (answer) {
      return answer;
    }
  }
  throw Object.assign(new Error('No verified lookup for this question'), {
    attempts,
    errors,
  });
}

// Only trusted local callers may opt in to public search. Keep this operation
// separate from the HTTP dispatcher and accept data, never verifier code.
export function discoverRequest(request) {
  const {
    source,
    from,
    to,
    examples,
    evidence = [],
    publicSearch,
  } = request ?? {};
  if (
    typeof source !== 'string' ||
    typeof to !== 'string' ||
    (from !== undefined && typeof from !== 'string') ||
    !Array.isArray(examples) ||
    !examples.length ||
    !examples.every(
      (row) =>
        row && Object.hasOwn(row, 'data') && Object.hasOwn(row, 'expected')
    ) ||
    !Array.isArray(evidence) ||
    !evidence.every((row) => typeof row?.text === 'string') ||
    (publicSearch !== undefined && typeof publicSearch !== 'string')
  ) {
    throw new Error(
      'Expected source, to and model examples with data and expected values'
    );
  }
  return discoverQuestion(source, to, {
    from,
    examples,
    evidence,
    publicSearch,
  });
}

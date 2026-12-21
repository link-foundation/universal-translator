import { createHash } from 'node:crypto';

export const editionFile = new URL('./python-editions.jsonl', import.meta.url);
export const pythonEditions = [
  'python@2',
  'python@3.5',
  'python@3.12',
  'python@3.13',
];

function verified(text, sha256, label) {
  if (createHash('sha256').update(text, 'utf8').digest('hex') !== sha256) {
    throw new Error(`Stale Python edition input for ${label}`);
  }
  return text;
}

function patch(text, edits) {
  const input = Buffer.from(text);
  let position = 0;
  let result = '';
  for (const [start, end, replacement] of edits) {
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < position ||
      end < start ||
      end > input.length ||
      typeof replacement !== 'string'
    ) {
      throw new Error('Invalid Python edition edit');
    }
    result += input.toString('utf8', position, start) + replacement;
    position = end;
  }
  return result + input.toString('utf8', position);
}

export function editionInputs(test, recipe) {
  const { pageid, revision, pythonSha256, py35, py27, sha35, sha27 } = recipe;
  if (test.revision !== revision) {
    throw new Error(`Stale Python edition revision on ${pageid}`);
  }
  const current = verified(test.sources.python, pythonSha256, pageid);
  const old = verified(patch(current, py35), sha35, pageid);
  const legacy = verified(patch(old, py27), sha27, pageid);
  return {
    'python@3.13': current,
    'python@3.12': current,
    'python@3.5': old,
    'python@2': legacy,
  };
}

export function attachEditions(contracts, lines) {
  const remaining = new Set(
    [...contracts]
      .filter(([, test]) => test.scope === 'priority')
      .map(([id]) => id)
  );
  for (const line of lines) {
    const recipe = JSON.parse(line);
    if (!remaining.delete(recipe.pageid)) {
      throw new Error(`Duplicate or unexpected Python page ${recipe.pageid}`);
    }
    const test = contracts.get(recipe.pageid);
    if (pythonEditions.some((id) => Object.hasOwn(test.sources, id))) {
      throw new Error(`Duplicate Python edition on ${recipe.pageid}`);
    }
    Object.assign(test.sources, editionInputs(test, recipe));
  }
  if (remaining.size) {
    throw new Error(`Missing Python editions on ${[...remaining].join(', ')}`);
  }
}

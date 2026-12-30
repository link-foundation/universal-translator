// Kova uses a wildcard for an unread counter. Preserve the source spelling
// for round trips, and allocate a fresh variable for handwritten wildcards.
import { neutralName } from '../../meta/names.js';
import { walk } from '../../meta/tree.js';

const prefix = 'Universal Translator unused counter: ';

function unused(body, identifier) {
  let found = false;
  walk(body, (part) => {
    if (part.name === identifier || part.callee === identifier) {
      found = true;
    }
  });
  return !found;
}

export function counterNote({ body, variable }) {
  if (unused(body, variable)) {
    return `// ${prefix}${variable}`;
  }
}

function sourceName(item, body) {
  if (item?.kind !== 'Comment' || !item.text.startsWith(prefix)) {
    return;
  }
  const identifier = item.text.slice(prefix.length);
  if (
    /^[\p{L}_][\p{L}\p{N}_]*$/u.test(identifier) &&
    neutralName(identifier) &&
    unused(body, identifier)
  ) {
    return identifier;
  }
}

function freshName(parser) {
  parser.counterNames ??= new Set(
    parser.tokens
      .filter(({ type }) => type === 'name')
      .map(({ value }) => neutralName(value))
  );
  parser.nextCounter ??= 0;
  let candidate;
  do {
    candidate = `kova_unused${parser.nextCounter++}`;
  } while (parser.counterNames.has(neutralName(candidate)));
  return candidate;
}

export function nameCounters(parser, items) {
  const result = [];
  for (const item of items) {
    if (item.kind === 'CountingLoop' && item.variable === '_') {
      const original = sourceName(result.at(-1), item.body);
      if (original) {
        result.pop();
      }
      item.variable = original ?? freshName(parser);
    }
    result.push(item);
  }
  return result;
}

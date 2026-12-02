// Inventory the meta node kinds the JavaScript engine creates and the field
// names each object literal gives them, by scanning js/src for `kind: '...'`
// inside an object literal. Prints "Kind: field field ..." sorted by kind.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function files(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory()
      ? files(path)
      : path.endsWith('.js')
        ? [path]
        : [];
  });
}

const fields = new Map();
for (const file of files('js/src')) {
  const text = readFileSync(file, 'utf8');
  const pattern = /kind:\s*'([A-Z][A-Za-z]*)'/g;
  let match;
  while ((match = pattern.exec(text))) {
    // Find the enclosing `{`.
    let depth = 0;
    let start = match.index;
    while (start > 0) {
      start -= 1;
      if (text[start] === '}' || text[start] === ')' || text[start] === ']') {
        depth += 1;
      } else if (
        text[start] === '{' ||
        text[start] === '(' ||
        text[start] === '['
      ) {
        if (depth === 0 && text[start] === '{') {
          break;
        }
        depth -= 1;
      }
    }
    // Find the matching `}`.
    depth = 0;
    let end = start;
    for (; end < text.length; end += 1) {
      const c = text[end];
      if (c === '{' || c === '(' || c === '[') {
        depth += 1;
      } else if (c === '}' || c === ')' || c === ']') {
        depth -= 1;
        if (depth === 0) {
          break;
        }
      }
    }
    const body = text.slice(start + 1, end);
    // Top-level keys: split on commas at depth 0.
    const keys = [];
    let level = 0;
    let token = '';
    for (const c of `${body},`) {
      if ('{(['.includes(c)) {
        level += 1;
      }
      if ('})]'.includes(c)) {
        level -= 1;
      }
      if (c === ',' && level === 0) {
        const trimmed = token.trim();
        const key = /^\.\.\./.test(trimmed)
          ? `...`
          : /^([A-Za-z_$][\w$]*)\s*(?::|$)/.exec(trimmed)?.[1];
        if (key && key !== 'kind') {
          keys.push(key);
        }
        token = '';
      } else {
        token += c;
      }
    }
    const set = fields.get(match[1]) ?? new Set();
    keys.forEach((k) => set.add(k));
    fields.set(match[1], set);
  }
}
for (const [kind, set] of [...fields].sort()) {
  console.log(`${kind}: ${[...set].join(' ')}`);
}

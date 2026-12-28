// Proof clauses contain AnTT terms, not executable Rattle expressions. Keep
// their binders and propositions apart from the code sent to the scalar reader.
const clauses = new Set([
  'requires',
  'ensures',
  'total_if',
  'always',
  'panics_only_if',
  'canceled',
  'spec',
  'ghost',
]);
export const hasContracts = (source, language) =>
  language === 'rattle' &&
  /#\s*\[|\b(?:pub\s+fn|ghost|requires|ensures|total_if|always|panics_only_if|canceled|spec)\b/u.test(
    source
  );

function invalid(reason) {
  throw new Error(`Rattle contract: ${reason}`);
}

// Work in source offsets so the executable reader retains its line numbers.
// Braces in strings and comments never delimit an AnTT term or routine.
function topLevel(source) {
  const pattern =
    /"(?:\\[\s\S]|[^"\\])*"|'(?:\\.|[^'\\])'|\/\/[^\n]*|\/\*[\s\S]*?\*\/|[A-Za-z_]\w*|[^\s]/gu;
  const tokens = [];
  let depth = 0;
  for (const { 0: word, index: start } of source.matchAll(pattern)) {
    if (word.startsWith('//') || word.startsWith('/*')) {
      continue;
    }
    if (!depth) {
      tokens.push({ word, start, end: start + word.length });
    }
    if (word === '{') {
      depth++;
    } else if (word === '}') {
      if (!depth) {
        invalid('unexpected closing brace');
      }
      if (!--depth) {
        tokens.at(-1).end = start + 1;
      }
    }
  }
  if (depth) {
    invalid('unclosed brace');
  }
  return tokens;
}

function proposition(source, token) {
  if (token?.word !== '{') {
    invalid('expected a braced AnTT proposition');
  }
  const term = source.slice(token.start + 1, token.end - 1).trim();
  if (!term) {
    invalid('empty AnTT proposition');
  }
  return term;
}

function readClause(source, tokens, pos) {
  const keyword = tokens[pos].word;
  const index = tokens[pos + 1]?.word === '{' ? pos + 1 : pos + 2;
  const binder = index === pos + 1 ? '' : tokens[pos + 1]?.word;
  if (binder && !/^[A-Za-z_]\w*$/u.test(binder)) {
    invalid('invalid AnTT binder');
  }
  const term = proposition(source, tokens[index]);
  return { clause: { kind: 'RattleClause', keyword, binder, term }, index };
}

function routine(source, tokens, pos, start) {
  const name = tokens[pos + 1]?.word;
  const conditions = [];
  const attributes = source.slice(start, tokens[pos].start).trim();
  let index = pos + 2;
  while (tokens[index] && tokens[index].word !== ')') {
    index++;
  }
  index++;
  while (
    tokens[index] &&
    tokens[index].word !== '{' &&
    !clauses.has(tokens[index].word)
  ) {
    index++;
  }
  const headerEnd = tokens[index]?.start;
  while (clauses.has(tokens[index]?.word)) {
    const result = readClause(source, tokens, index);
    conditions.push(result.clause);
    index = result.index + 1;
  }
  if (tokens[index]?.word !== '{') {
    invalid(`expected body for ${name}`);
  }
  return {
    declaration: {
      kind: 'RattleRoutine',
      name,
      attributes,
      conditions,
      signature: source
        .slice(tokens[pos].start, headerEnd)
        .replaceAll(/\s/gu, ''),
    },
    headerEnd,
    index,
  };
}

function afterAttributes(tokens, pos) {
  while (
    tokens[pos]?.word === '#' &&
    tokens[pos + 1]?.word === '[' &&
    tokens[pos + 3]?.word === ']'
  ) {
    pos += 4;
  }
  if (tokens[pos]?.word === 'pub') {
    pos++;
  }
  return pos;
}

export function readContracts(source, language) {
  if (!hasContracts(source, language)) {
    return undefined;
  }
  const tokens = topLevel(source);
  const routines = [];
  const ghosts = [];
  const parts = [];
  let cursor = 0;
  const erase = (start, end) => {
    parts.push(
      source.slice(cursor, start),
      source.slice(start, end).replaceAll(/[^\n]/gu, ' ')
    );
    cursor = end;
  };
  for (let pos = 0; pos < tokens.length; pos++) {
    const start = tokens[pos].start;
    if (tokens[pos].word === 'ghost' && tokens[pos + 1]?.word === '{') {
      ghosts.push({
        kind: 'RattleImport',
        term: proposition(source, tokens[pos + 1]),
      });
      if (tokens[pos + 2]?.word !== ';') {
        invalid('expected semicolon after ghost import');
      }
      pos += 2;
      erase(start, tokens[pos].end);
      continue;
    }
    pos = afterAttributes(tokens, pos);
    if (tokens[pos]?.word !== 'fn') {
      if (start !== tokens[pos]?.start) {
        invalid('expected function');
      }
      continue;
    }
    const { declaration, headerEnd, index } = routine(
      source,
      tokens,
      pos,
      start
    );
    if (declaration.attributes || declaration.conditions.length) {
      erase(start, tokens[pos].start);
      erase(headerEnd, tokens[index].start);
    }
    routines.push(declaration);
    pos = index;
  }
  if (!parts.length) {
    return undefined;
  }
  return {
    code: parts.join('') + source.slice(cursor),
    contracts: { kind: 'RattleContracts', ghosts, routines },
  };
}

export function requireContracts(meta, target) {
  if (meta.rattle && target !== 'rattle') {
    invalid(`cannot preserve AnTT obligations in ${target}`);
  }
}

export function writeContracts(text, contracts) {
  if (!contracts) {
    return text;
  }
  const remaining = new Map(
    contracts.routines.map((node) => [node.name, node])
  );
  const main = remaining.has('main');
  const tokens = topLevel(text);
  const parts = contracts.ghosts.map(({ term }) => `ghost { ${term} };\n`);
  let cursor = 0;
  for (let pos = 0; pos < tokens.length; pos++) {
    const { word, start } = tokens[pos];
    if (word !== 'fn') {
      continue;
    }
    const name = tokens[pos + 1].word;
    const node = remaining.get(name);
    if (!node) {
      continue;
    }
    remaining.delete(name);
    const { index, declaration } = routine(text, tokens, pos, start);
    if (node.signature !== declaration.signature) {
      invalid('signature changed during emission');
    }
    const header = text.slice(start, tokens[index].start).trimEnd();
    parts.push(
      text.slice(cursor, start),
      node.attributes ? `${node.attributes} ` : '',
      header
    );
    for (const { keyword, binder, term } of node.conditions) {
      parts.push(`\n    ${keyword}${binder ? ` ${binder}` : ''} { ${term} }`);
    }
    parts.push(node.conditions.length ? '\n' : ' ');
    cursor = tokens[index].start;
    pos = index;
  }
  if (remaining.size) {
    invalid('routine renamed or removed during emission');
  }
  const result = parts.join('') + text.slice(cursor);
  return main ? result : result.replace(/\n+fn main\(\) \{\s*\}\s*$/u, '\n');
}

// Some declarations disappear during lowering (e.g. a typed local becomes
// an assignment). Conversely, assembly hoists literals out of instructions.
// Carry the line ownership of their uses over to those separate definitions.
import { layoutSyntax, layoutTokens } from './layout.js';

const typed = new Set([
  'ada',
  'pascal',
  'fortran',
  'basic',
  'vb',
  'c',
  'cpp',
  'java',
  'csharp',
  'go',
  'rust',
  'typescript',
  'd',
  'objc',
]);
const data = new Set(['nasm', 'arm64', 'gas', 'llvm', 'wat']);

function variables(line, id) {
  switch (id) {
    case 'ada':
    case 'pascal':
      return /^(?:var\s+)?([\w, ]+)\s*:\s*[^;:=]+;$/iu.exec(line)?.[1];
    case 'fortran':
      return /^(?:integer|real|logical|character|type)\b[^:]*::\s*([\w, ]+)$/iu.exec(
        line
      )?.[1];
    case 'basic':
    case 'vb':
      return /^Dim\s+([\w, ]+)\s+As\s+\w+$/iu.exec(line)?.[1];
    case 'go':
      return /^var\s+([\w, ]+)\s+\w+$/u.exec(line)?.[1];
    case 'rust':
    case 'typescript':
      return /^let\s+(?:mut\s+)?(\w+)\s*:\s*\w+;$/u.exec(line)?.[1];
    default:
      return /^(?:unsigned\s+)?(?:int|long|short|double|float|bool|boolean|char|string|int\d+_t)(?:\[\])?\s+([\w, ]+);$/iu.exec(
        line
      )?.[1];
  }
}

function bindingLine(line, lines, loop, links, id) {
  let owner = line;
  // Pascal's indexed loop and its element binding become one foreach.
  if (
    !links.has(line) &&
    id === 'pascal' &&
    line === loop + 2 &&
    lines[loop + 1].trim().toLowerCase() === 'begin' &&
    /^\s*\w+\s*:=\s*\w+\[\w+\];\s*$/u.test(lines[line])
  ) {
    owner = loop;
  }
  return owner;
}

function declarationRows(lines, syntax) {
  const declarations = new Map();
  for (const [row, line] of lines.entries()) {
    const names = variables(line.trim(), syntax.id);
    if (names) {
      declarations.set(
        row,
        names.split(',').map((name) => name.trim().toLowerCase())
      );
    }
  }
  return declarations;
}

function localDefinitions(lines, syntax, links, connect, replaced) {
  const declarations = declarationRows(lines, syntax);
  if (!declarations.size) {
    return;
  }
  // Only consider identifiers in code. A comment or a literal containing
  // the name before its initialisation is not a use.
  const tokens = layoutTokens([...lines.join('\n')], layoutSyntax(syntax));
  const pending = new Map();
  let previous = -1;
  let loop;
  for (const { kind, key, line } of tokens) {
    if (kind !== 'word') {
      continue;
    }
    if (line !== previous) {
      previous = line;
      if (['wfunction', 'wprocedure', 'wsubroutine'].includes(key)) {
        pending.clear();
      }
      for (const name of declarations.get(line) ?? []) {
        pending.set(`w${name.replaceAll('_', '')}`, line);
      }
      loop = key === 'wfor' ? line : loop;
    }
    if (declarations.has(line) || !pending.has(key)) {
      continue;
    }
    const declaration = pending.get(key);
    pending.delete(key);
    const owner = bindingLine(line, lines, loop, links, syntax.id);
    const first = links.get(owner)?.[0];
    if (first !== undefined) {
      replaced.add(declaration);
      connect(declaration, first);
      if (owner !== line) {
        connect(line, first);
      }
    }
  }
}

function textDefinitions(lines, id, links, connect) {
  const labels = new Map();
  const wat = id === 'wat';
  for (const [row, line] of lines.entries()) {
    const label = wat
      ? /^\s*\(data \(i32\.const (\d+)\)/u.exec(line)
      : /^\s*@?(text[_.]\d+)(?::\s*(?:db|\.asciz)\b|\s*=\s*private\b)/u.exec(
          line
        );
    if (label) {
      labels.set(label[1], row);
    }
  }
  if (!labels.size) {
    return;
  }
  for (const [row, peers] of links) {
    const line = lines[row];
    const ref = wat
      ? /^\s*i32\.const (\d+)$/u.exec(line)
      : /^\s+(?![;#/]).*?\b(text[_.]\d+)\b/u.exec(line);
    const definition = ref && labels.get(ref[1]);
    if (!Number.isInteger(definition) || definition === row) {
      continue;
    }
    if (
      wat &&
      !/^\s*call \$(?:ut\.)?(?:print_text|print_error_text|text_value)$/u.test(
        lines[row + 2]
      )
    ) {
      continue;
    }
    for (const peer of peers) {
      connect(definition, peer);
    }
  }
}

export function definitionLines(texts, syntaxes, pairs) {
  if (syntaxes[0].id === syntaxes[1].id) {
    return pairs;
  }
  const extra = new Map();
  const replaced = [new Set(), new Set()];
  syntaxes.forEach((syntax, side) => {
    const id = syntax.id;
    if (!typed.has(id) && !data.has(id)) {
      return;
    }
    const links = new Map();
    for (const pair of pairs) {
      const row = pair[side];
      if (!links.has(row)) {
        links.set(row, []);
      }
      links.get(row).push(pair[1 - side]);
    }
    const connect = (row, peer) => {
      const pair = side ? [peer, row] : [row, peer];
      extra.set(pair.join(':'), pair);
    };
    const lines = texts[side].split(/\r?\n/u);
    if (data.has(id)) {
      textDefinitions(lines, id, links, connect);
    } else {
      localDefinitions(lines, syntax, links, connect, replaced[side]);
    }
  });
  if (!extra.size) {
    return pairs;
  }
  for (const [a, b] of pairs) {
    if (!replaced[0].has(a) && !replaced[1].has(b)) {
      extra.set(`${a}:${b}`, [a, b]);
    }
  }
  return [...extra.values()].sort(([a, b], [c, d]) => a - c || b - d);
}

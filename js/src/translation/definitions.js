// Some declarations disappear during lowering (e.g. a typed local becomes
// an assignment). Conversely, assembly hoists literals out of instructions.
// Carry the line ownership of their uses over to those separate definitions.
import headers from '../../../data/routine-headers.json' with { type: 'json' };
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
const stackOffset = /^\.set (\w+\.(\w+)), -?\d+$/u;
const locals = {
  nasm: {
    declaration: /^%define %\$(\w+) qword \[rbp - \d+\]$/u,
    use: /^(?:mov|push) %\$(\w+)(?:, \w+)?$/u,
  },
  gas: {
    declaration: stackOffset,
    use: /^(?:movq %\w+, |pushq )(\w+\.\w+)\(%rbp\)$/u,
  },
  arm64: {
    declaration: stackOffset,
    use: /^(?:str|ldr) x\d+, \[x29, #(\w+\.\w+)\]$/u,
  },
  jvm: {
    declaration: /^\.var (\d+) is (\w+)\b/u,
    use: /^[ailfd](?:store|load) (\d+)$/u,
  },
  cil: {
    declaration: /^\.locals init \((.+)\)$/u,
    use: /^(?:st|ld)loc (\d+)$/u,
  },
  llvm: {
    declaration: /^%(\w+)\.addr = alloca /u,
    use: /^(?:store |%\S+ = load ).*, ptr %(\w+)\.addr$/u,
  },
  wat: {
    declaration: /^\(local \$(\w+) /u,
    use: /^local\.(?:get|set|tee) \$(\w+)$/u,
  },
};

function variables(line, id) {
  switch (id) {
    case 'ada':
    case 'pascal':
      return /^(?:var\s+)?([\w, ]+)\s*:\s*[^;:=]+;$/iu.exec(line)?.[1];
    case 'fortran':
      // An allocatable array can have dimension(:) before the separator.
      return /^(?:integer|real|logical|character|type)\b.*::\s*([\w, ]+)$/iu.exec(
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

// An indexed loop and its first element binding can become one foreach.
// Match the actual loop index so an unrelated lookup keeps its own origin.
const elementPatterns = {
  pascal: /^\s*\w+\s*:=\s*\w+\[(\w+)\];\s*$/u,
  ada: /^\s*\w+\s*:=\s*(?:Ut_Input_\w+\s*\()?\w+\s*\((\w+)\)\)?;\s*$/iu,
  fortran: /^\s*\w+\s*=\s*\w+\s*\((\w+)\s*\+\s*1\)\s*$/u,
};

function bindingLine(line, lines, loop, links, id) {
  if (links.has(line) || loop === undefined || !elementPatterns[id]) {
    return line;
  }
  const first =
    id === 'pascal' && /^\s*begin\s*$/iu.test(lines[loop + 1])
      ? loop + 2
      : loop + 1;
  const index = /^\s*(?:for|do)\s+(\w+)\b/iu.exec(lines[loop])?.[1];
  const used = elementPatterns[id].exec(lines[line])?.[1];
  return line === first && used && used.toLowerCase() === index?.toLowerCase()
    ? loop
    : line;
}

// Alignment ignores case and separators across languages. Within a single
// source, My_Value and MyValue are distinct even in Pascal.
function bindingName(name, syntax) {
  return syntax.caseInsensitive ? name.toLowerCase() : name;
}

function declarationRows(lines, syntax) {
  const declarations = new Map();
  for (const [row, line] of lines.entries()) {
    const names = variables(
      line.split(syntax.lineComment, 1)[0].trim(),
      syntax.id
    );
    if (names) {
      declarations.set(
        row,
        names.split(',').map((name) => bindingName(name.trim(), syntax))
      );
    }
  }
  return declarations;
}

function rememberBinding(bindings, owner, key, declaration) {
  if (!bindings.has(owner)) {
    bindings.set(owner, new Map());
  }
  bindings.get(owner).set(key, declaration);
}

function startLine(pending, declarations, line, key) {
  if (['wfunction', 'wprocedure', 'wsubroutine'].includes(key)) {
    pending.clear();
  }
  for (const name of declarations.get(line) ?? []) {
    pending.set(name, line);
  }
}

function localDefinitions(lines, syntax, links, connect, replaced, bindings) {
  const declarations = declarationRows(lines, syntax);
  if (!declarations.size) {
    return;
  }
  // Only consider identifiers in code. A comment or a literal containing
  // the name before its initialisation is not a use.
  const chars = [...lines.join('\n')];
  const tokens = layoutTokens(chars, layoutSyntax(syntax));
  const pending = new Map();
  let previous = -1;
  let loop;
  for (const { kind, key, line, start, end } of tokens) {
    if (kind !== 'word') {
      continue;
    }
    if (line !== previous) {
      previous = line;
      startLine(pending, declarations, line, key);
      if (key === (syntax.id === 'fortran' ? 'wdo' : 'wfor')) {
        loop = line;
      }
    }
    if (declarations.has(line) || !pending.size) {
      continue;
    }
    const name = bindingName(chars.slice(start, end).join(''), syntax);
    const declaration = pending.get(name);
    if (!pending.delete(name)) {
      continue;
    }
    const owner = bindingLine(line, lines, loop, links, syntax.id);
    const first = links.get(owner)?.[0];
    if (first !== undefined) {
      rememberBinding(bindings, owner, key, declaration);
      replaced.add(declaration);
      connect(declaration, first);
      if (owner !== line) {
        connect(line, first);
      }
    }
  }
}

// Two typed programs can declare the same local on separate lines. Match
// names only within already related uses, including multi-binding loops.
function pairedDeclarations([left, right], pairs, extra) {
  for (const [a, b] of pairs) {
    if (!left.has(a) || !right.has(b)) {
      continue;
    }
    for (const [key, from] of left.get(a)) {
      const to = right.get(b).get(key);
      if (to !== undefined) {
        extra.set([from, to].join(':'), [from, to]);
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
      : /^\s+(?![\s;#/]).*?\b(text[_.]\d+)\b/u.exec(line);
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

// Lowering emits the procedure prologue outside the instructions owned by
// statements. Relate only unambiguous routine names in the two languages.
const headerPatterns = new Map(
  headers.flatMap(([languages, pattern]) => {
    const regex = new RegExp(pattern, 'iu');
    return languages.split(' ').map((language) => [language, regex]);
  })
);
const routineKey = (name) => name.replaceAll(/[_-]/gu, '').toLowerCase();

function routineRows(lines, id, row, name, args) {
  const rows = [row];
  const label = id === 'nasm' ? row - 1 : row + 1;
  if (
    ['nasm', 'gas', 'arm64'].includes(id) &&
    lines[label]?.trim() === `${name}:`
  ) {
    rows.push(label);
  }
  if (id === 'agda' && lines[row + 1]?.trim().startsWith(`f-${name} `)) {
    rows.push(row + 1);
  }
  if (id === 'fortran') {
    const names = args
      .toLowerCase()
      .split(',')
      .map((arg) => arg.trim());
    for (let i = row + 1; i < lines.length; i++) {
      const declaration = variables(lines[i].trim(), id);
      if (!declaration) {
        break;
      }
      if (
        declaration
          .split(',')
          .some((item) => names.includes(item.trim().toLowerCase()))
      ) {
        rows.push(i);
      }
    }
  }
  return rows;
}

function parameterRows(lines, id, row, args) {
  const result = new Map();
  const remember = (name, owner) => {
    const key = routineKey(name);
    result.set(key, result.has(key) ? undefined : owner);
  };
  for (const word of args.match(/\w+/gu) ?? []) {
    remember(word, row);
  }
  if (id === 'perl') {
    const bindings = /^my \(([^)]*)\) = @_;$/u.exec(
      lines[row + 1]?.trim()
    )?.[1];
    for (const word of bindings?.match(/\w+/gu) ?? []) {
      remember(word, row + 1);
    }
  }
  if (id === 'bash') {
    for (let i = row + 1; i < lines.length; i++) {
      const match = /^local (\w+)=\$(?:\d+|\{\d+\})$/u.exec(lines[i].trim());
      if (!match) {
        break;
      }
      remember(match[1], i);
    }
  }
  return result;
}

function routines(text, syntax) {
  const pattern = headerPatterns.get(syntax.id);
  const index = new Map();
  if (!pattern) {
    return index;
  }
  const lines = text.split(/\r?\n/u);
  // A signature inside a multiline comment or string is not a declaration.
  const skip = insideLiterals(text, syntax);
  for (const [row, line] of lines.entries()) {
    const match = !skip.has(row) && pattern.exec(line.trim());
    if (!match) {
      continue;
    }
    const [, name, args = ''] = match;
    const key = routineKey(name);
    const rows = routineRows(lines, syntax.id, row, name, args);
    const parameters = parameterRows(lines, syntax.id, row, args);
    index.set(key, index.has(key) ? undefined : { rows, parameters });
  }
  return index;
}

function insideLiterals(text, syntax) {
  const skip = new Set();
  for (const token of layoutTokens([...text], layoutSyntax(syntax))) {
    if (token.kind === 'comment' || token.kind === 'string') {
      for (let row = token.line + 1; row <= token.last; row++) {
        skip.add(row);
      }
    }
  }
  return skip;
}

function routineLinks(texts, syntaxes, extra) {
  const peers = [new Map(), new Map()];
  if (
    !syntaxes.some(
      ({ id }) => Object.hasOwn(locals, id) || id === 'fortran' || id === 'agda'
    )
  ) {
    return peers;
  }
  const [left, right] = texts.map((text, i) => routines(text, syntaxes[i]));
  for (const [key, a] of left) {
    const b = right.get(key);
    if (!key || key === 'main' || !a || !b) {
      continue;
    }
    peers[0].set(a.rows[0], b);
    peers[1].set(b.rows[0], a);
    for (const from of a.rows) {
      for (const to of b.rows) {
        extra.set([from, to].join(':'), [from, to]);
      }
    }
  }
  return peers;
}

// CIL encodes a whole local declaration list in one line. The JVM uses
// explicit slot numbers. The other targets refer to each local by name.
function rememberSlots(pending, id, fields, row) {
  if (id === 'cil') {
    for (const [slot, entry] of fields[1].split(',').entries()) {
      pending.set(String(slot), [row, entry.trim().split(/\s+/u).at(-1)]);
    }
  } else {
    pending.set(fields[1], [row, fields[2] ?? fields[1]]);
  }
}

function argumentOwner(routine, name, id, code, peer) {
  if (!routine || id === 'cil' || id === 'wat') {
    return;
  }
  // JVM parameters are loaded from slots directly. Other machines first
  // store the argument in a prologue with no statement of its own.
  if (id === 'jvm' ? /^[ailfd]load /u.test(code) : peer === undefined) {
    return routine.parameters.get(routineKey(name));
  }
}

function loopBinding(line, name) {
  const match =
    /^\s*for(?:each)?\s*(?:\(\s*)?(?:(?:my|let|const|var)\s+)?\$?(\w+)\b/iu.exec(
      line
    );
  return match?.[1] === name;
}

function machineLocals(lines, id, links, connect, other, headersByRow) {
  let routine;
  const pending = new Map();
  const { declaration, use } = locals[id];
  let previous;
  for (const [row, line] of lines.entries()) {
    const code = line.trim();
    if (/^(?:\.method |define |\(func |%push |\.type )/u.test(code)) {
      pending.clear();
      routine = headersByRow.get(row);
      previous = undefined;
    }
    const fields = declaration.exec(code);
    if (fields) {
      rememberSlots(pending, id, fields, row);
    }
    const slot = use.exec(code)?.[1];
    if (pending.has(slot)) {
      const [definition, name] = pending.get(slot);
      pending.delete(slot);
      let peer = links.get(row)?.[0];
      const argument = argumentOwner(routine, name, id, code, peer);
      if (argument !== undefined) {
        connect(definition, argument);
        if (peer === undefined) {
          connect(row, argument);
          continue;
        }
      }
      // A foreach folds the element fetch into the preceding loop header.
      // Only inherit it if that header binds the same variable.
      if (
        peer === undefined &&
        previous !== undefined &&
        loopBinding(other[previous], name)
      ) {
        peer = previous;
        connect(row, peer);
      }
      if (peer !== undefined) {
        connect(definition, peer);
      }
    }
    previous = links.get(row)?.[0] ?? previous;
  }
}

export function definitionLines(texts, syntaxes, pairs) {
  if (syntaxes[0].id === syntaxes[1].id) {
    return pairs;
  }
  const extra = new Map();
  const headersByRow = routineLinks(texts, syntaxes, extra);
  const replaced = [new Set(), new Set()];
  const bindings = [new Map(), new Map()];
  syntaxes.forEach((syntax, side) => {
    const id = syntax.id;
    if (!typed.has(id) && !data.has(id) && !Object.hasOwn(locals, id)) {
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
    }
    if (Object.hasOwn(locals, id)) {
      machineLocals(
        lines,
        id,
        links,
        connect,
        texts[1 - side].split(/\r?\n/u),
        headersByRow[side]
      );
    } else if (typed.has(id)) {
      localDefinitions(
        lines,
        syntax,
        links,
        connect,
        replaced[side],
        bindings[side]
      );
    }
  });
  if (!extra.size) {
    return pairs;
  }
  pairedDeclarations(bindings, pairs, extra);
  for (const [a, b] of pairs) {
    if (!replaced[0].has(a) && !replaced[1].has(b)) {
      extra.set(`${a}:${b}`, [a, b]);
    }
  }
  return [...extra.values()].sort(([a, b], [c, d]) => a - c || b - d);
}

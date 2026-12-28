// Translation phase 2 splices physical lines before recognizing a directive.
// Leave ordinary translation units and conditional compilation to the C reader.
export const cppMacroStrategies = [
  'preserve',
  'auto',
  'constexpr',
  'values',
  'visitor',
  'inline',
];

function readDirective(line) {
  if (
    line.startsWith('//') ||
    (line.startsWith('/*') && line.indexOf('*/', 2) === line.length - 2)
  ) {
    return { kind: 'CHeaderComment', spelling: line };
  }
  if (/^#\s*pragma\s+once$/u.test(line)) {
    return { kind: 'CPragmaOnce' };
  }
  const include = /^#\s*include\s*(<[^>]+>|"[^"]+")$/u.exec(line);
  if (include) {
    return { kind: 'CHeaderInclude', path: include[1] };
  }
  const match = /^#\s*define\s+([A-Za-z_]\w*)(\([^)]*\))?(.*)$/u.exec(line);
  if (!match || (!match[2] && match[3].startsWith('('))) {
    return undefined;
  }
  const [, name, parameters = '', body] = match;
  return { kind: 'CDefine', name, parameters, replacement: body.trim() };
}

function readGuardEnd(line, guard, closed) {
  const end = /^#\s*endif\b(.*)$/u.exec(line);
  if (guard && !closed && end) {
    const comment = end[1].trim();
    if (!comment || readDirective(comment)?.kind === 'CHeaderComment') {
      return { kind: 'CGuardEnd', comment };
    }
  }
}

// Recognize only an outer include guard. Its empty definition is part of
// the control structure and must survive even an explicit table conversion.
function readHeader(lines) {
  const definitions = [];
  let guard = '';
  let closed = false;
  let macros = 0;
  for (let i = 0; i < lines.length; i++) {
    const start = /^#\s*ifndef\s+([A-Za-z_]\w*)$/u.exec(lines[i]);
    if (start) {
      const name = /^#\s*define\s+([A-Za-z_]\w*)$/u.exec(lines[++i])?.[1];
      if (guard || macros || name !== start[1]) {
        return undefined;
      }
      guard = name;
      definitions.push({ kind: 'CGuardStart', name });
      continue;
    }
    const end = readGuardEnd(lines[i], guard, closed);
    if (end) {
      definitions.push(end);
      closed = true;
      continue;
    }
    const node = readDirective(lines[i]);
    if (!node || (closed && node.kind !== 'CHeaderComment')) {
      return undefined;
    }
    macros += Number(node.kind === 'CDefine');
    definitions.push(node);
  }
  if (macros && (!guard || closed)) {
    return { kind: 'CDefinitions', definitions };
  }
}

export function readMacros(source, language) {
  if (!['c', 'cpp'].includes(language) || !source.includes('define')) {
    return undefined;
  }
  const spliced = source.replaceAll('\r\n', '\n').replaceAll('\\\n', '');
  const lines = source.endsWith('\\') ? spliced.slice(0, -1) : spliced;
  return readHeader(
    lines
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  );
}

// A preprocessor comma separates arguments only at the outer parenthesis
// depth. Quoted text and comments can contain delimiters of their own.
function tokensOf(text) {
  const pattern =
    /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?\*\/|\/\/.*|[A-Za-z_]\w*|\s+|./gu;
  const tokens = text.match(pattern) ?? [];
  if (
    tokens.some(
      (token, index) =>
        ['"', "'", '#'].includes(token) ||
        (token === '/' && tokens[index + 1] === '*')
    )
  ) {
    return undefined;
  }
  return tokens.map((token) =>
    token.startsWith('/') && token.length > 1 ? ' ' : token
  );
}

function readRow(tokens, pos, callback) {
  const row = [];
  let depth = 1;
  let start = pos;
  while (depth && pos < tokens.length) {
    const token = tokens[pos++];
    if (token === callback) {
      return undefined;
    }
    if (token === '(') {
      depth++;
    }
    if (token === ')') {
      depth--;
    }
    if (!depth || (depth === 1 && token === ',')) {
      const field = tokens
        .slice(start, pos - 1)
        .join('')
        .trim();
      if (!field) {
        return undefined;
      }
      row.push(field);
      start = pos;
    }
  }
  return depth ? undefined : { row, pos };
}

function rowsOf({ parameters, replacement }) {
  const callback = /^\(\s*([A-Za-z_]\w*)\s*\)$/u.exec(parameters)?.[1];
  const tokens = tokensOf(replacement);
  if (!callback || !tokens) {
    return undefined;
  }
  let pos = 0;
  const skip = () => {
    while (pos < tokens.length && !tokens[pos].trim()) {
      pos++;
    }
  };
  const rows = [];
  skip();
  while (pos < tokens.length) {
    if (tokens[pos++] !== callback) {
      return undefined;
    }
    skip();
    if (tokens[pos++] !== '(') {
      return undefined;
    }
    const result = readRow(tokens, pos, callback);
    if (!result || (rows.length && result.row.length !== rows[0].length)) {
      return undefined;
    }
    const { row } = result;
    pos = result.pos;
    rows.push(row);
    skip();
  }
  return rows.length ? rows : undefined;
}

function table(name, rows, strategy, headers) {
  if (strategy === 'visitor') {
    const calls = rows.map((row) => `  visit(${row.join(', ')});`).join('\n');
    return `template<class Visitor>\nconstexpr void ${name}(Visitor&& visit) {\n${calls}\n}`;
  }
  headers.add('array');
  const values = strategy === 'values';
  headers.add(values ? 'tuple' : 'string_view');
  const elements = rows.map((row) =>
    values
      ? `std::make_tuple(${row.join(', ')})`
      : `std::array<std::string_view, ${row.length}>{${row
          .map((field) => JSON.stringify(field))
          .join(', ')}}`
  );
  const array = values
    ? 'std::array'
    : `std::array<std::array<std::string_view, ${rows[0].length}>, ${rows.length}>`;
  return `inline constexpr auto ${name} = ${array}{\n  ${elements.join(',\n  ')}\n};`;
}

function inlineDefinition({ name, parameters, replacement }) {
  const tokens = tokensOf(replacement);
  if (
    !tokens ||
    !tokens.join('').trim() ||
    tokens.some((word) => [';', '{', '}'].includes(word)) ||
    rowsOf({ parameters, replacement })?.length > 1
  ) {
    return undefined;
  }
  const expression = tokens.join('').trim();
  if (!parameters) {
    return `inline constexpr auto ${name} = (${expression});`;
  }
  const params = parameters.slice(1, -1).trim();
  const names = params ? params.split(',').map((word) => word.trim()) : [];
  if (
    new Set(names).size !== names.length ||
    names.some((word) => !/^[_A-Za-z]\w*$/u.test(word))
  ) {
    return undefined;
  }
  const args = names.map((word) => `auto ${word}`).join(', ');
  return `inline constexpr auto ${name} = [](${args}) { return (${expression}); };`;
}

function writeDirective(node) {
  switch (node.kind) {
    case 'CGuardStart':
      return `#ifndef ${node.name}\n#define ${node.name}`;
    case 'CGuardEnd':
      return node.comment ? `#endif ${node.comment}` : '#endif';
    case 'CHeaderInclude':
      return `#include ${node.path}`;
    case 'CPragmaOnce':
      return '#pragma once';
    case 'CHeaderComment':
      return node.spelling;
    default:
      throw new Error('Unexpected C header directive');
  }
}

export function writeMacros(meta, target, strategy = 'preserve') {
  if (
    !['c', 'cpp'].includes(target) ||
    (target === 'c' && strategy !== 'preserve')
  ) {
    throw new Error(
      'C macro definitions require C or C++ and conversion requires C++'
    );
  }
  if (!cppMacroStrategies.includes(strategy)) {
    throw new Error(`Unknown C++ macro strategy: ${strategy}`);
  }
  const headers = new Set();
  const definitions = meta.definitions.map((definition) => {
    if (definition.kind !== 'CDefine') {
      return writeDirective(definition);
    }
    const { name, parameters, replacement } = definition;
    if (strategy === 'inline') {
      const text = inlineDefinition(definition);
      if (text) {
        return text;
      }
    } else if (strategy !== 'preserve') {
      const rows = rowsOf(definition);
      if (rows) {
        return table(name, rows, strategy, headers);
      }
    }
    if (strategy === 'preserve' || strategy === 'auto') {
      return `#define ${name}${parameters}${replacement ? ` ${replacement}` : ''}`;
    }
    throw new Error(`Cannot convert macro ${name} using ${strategy}`);
  });
  const first = meta.definitions.findIndex((node) => node.kind === 'CDefine');
  definitions.splice(
    first,
    0,
    ...Array.from(headers, (header) => `#include <${header}>`)
  );
  return `${definitions.join('\n')}\n`;
}

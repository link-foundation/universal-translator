// Translation phase 2 splices physical lines before recognizing a directive.
// Keep conditional branches for the target preprocessor to select.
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
  const match = /^#\s*define\s+([A-Za-z_]\w*)(\([^)]*\))?(.*)$/su.exec(line);
  if (!match || (!match[2] && match[3].startsWith('('))) {
    return undefined;
  }
  const [, name, parameters = '', body] = match;
  const replacement = body.trim();
  const table = readTable(parameters, replacement);
  return { kind: 'CDefine', name, parameters, ...(table ?? { replacement }) };
}

function readGuardStart(line, next, guard, macros, depth) {
  if (!guard && !macros && !depth) {
    const name = /^#\s*ifndef\s+([A-Za-z_]\w*)$/u.exec(line)?.[1];
    if (name && /^#\s*define\s+([A-Za-z_]\w*)$/u.exec(next)?.[1] === name) {
      return { kind: 'CGuardStart', name };
    }
  }
}

function readGuardEnd(line, guard, closed) {
  const end = /^#\s*endif\b(.*)$/su.exec(line);
  if (guard && !closed && end) {
    const comment = end[1].trim();
    if (!comment || readDirective(comment)?.kind === 'CHeaderComment') {
      return { kind: 'CGuardEnd', comment };
    }
  }
}

// Check directive nesting without evaluating build flags. A true entry
// means the current group has already reached its final alternative.
function readConditional(match, branches) {
  const [, directive, argument] = match;
  const tokens = tokensOf(argument.trim());
  if (!tokens) {
    return undefined;
  }
  const test = tokens.map(withoutComment).join('').trim();
  switch (directive) {
    case 'else':
    case 'elif':
      if (
        branches.at(-1) !== false ||
        (directive === 'elif') !== Boolean(test)
      ) {
        return undefined;
      }
      branches[branches.length - 1] = directive === 'else';
      break;
    case 'endif':
      if (test || !branches.length) {
        return undefined;
      }
      branches.pop();
      break;
    default:
      if (!test || (directive !== 'if' && !/^[_a-zA-Z]\w*$/u.test(test))) {
        return undefined;
      }
      branches.push(false);
  }
  return { kind: 'CHeaderConditional', directive, tokens };
}

// Recognize only an outer include guard. Its empty definition is part of
// the control structure and must survive even an explicit table conversion.
function readHeader(lines) {
  const definitions = [];
  let guard = '';
  let closed = false;
  let macros = 0;
  const branches = [];
  for (let i = 0; i < lines.length; i++) {
    const start = readGuardStart(
      lines[i],
      lines[i + 1],
      guard,
      macros,
      branches.length
    );
    if (start) {
      i++;
      guard = start.name;
      definitions.push(start);
      continue;
    }
    const end = !branches.length && readGuardEnd(lines[i], guard, closed);
    if (end) {
      definitions.push(end);
      closed = true;
      continue;
    }
    const conditional = /^#\s*(if|ifndef|ifdef|elif|else|endif)\b(.*)$/su.exec(
      lines[i]
    );
    const node = conditional
      ? readConditional(conditional, branches)
      : readDirective(lines[i]);
    if (!node || (closed && node.kind !== 'CHeaderComment')) {
      return undefined;
    }
    macros += Number(node.kind === 'CDefine');
    definitions.push(node);
  }
  if (macros && !branches.length && (!guard || closed)) {
    return { kind: 'CDefinitions', definitions };
  }
}

// Phase 3 treats a whole block comment as whitespace. Newlines inside
// the comment cannot start a directive or terminate a replacement.
function directiveLines(source) {
  const parts =
    /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|\/\*|\/\/.*|\n/gu;
  let start = 0;
  const lines = [];
  for (const { index, 0: part } of source.matchAll(parts)) {
    if (part === '/*') {
      return [];
    }
    if (part === '\n') {
      lines.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  lines.push(source.slice(start).trim());
  return lines.filter(Boolean);
}

export function readMacros(source, language) {
  if (!['c', 'cpp'].includes(language) || !source.includes('define')) {
    return undefined;
  }
  const spliced = source.replaceAll('\r\n', '\n').replaceAll('\\\n', '');
  const lines = source.endsWith('\\') ? spliced.slice(0, -1) : spliced;
  return readHeader(directiveLines(lines));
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
  return tokens;
}

function withoutComment(token) {
  return token.startsWith('/') && token.length > 1 ? ' ' : token;
}

function withComments(definition, text) {
  const replacement = replacementOf(definition);
  if (!replacement.includes('/')) {
    return text;
  }
  const comments =
    tokensOf(replacement)?.filter((token) => withoutComment(token) !== token) ??
    [];
  return [...comments, text].join('\n');
}

function fieldText({ tokens }) {
  return tokens.map(withoutComment).join('').trim();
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
      const field = {
        kind: 'CMacroField',
        tokens: tokens.slice(start, pos - 1),
      };
      if (!fieldText(field)) {
        return undefined;
      }
      row.push(field);
      start = pos;
    }
  }
  return depth ? undefined : { row, pos };
}

function readTable(parameters, replacement) {
  const callback = /^\(\s*([A-Za-z_]\w*)\s*\)$/u.exec(parameters)?.[1];
  const tokens = tokensOf(replacement);
  if (!callback || !tokens) {
    return undefined;
  }
  let pos = 0;
  const skip = () => {
    const start = pos;
    while (pos < tokens.length && !withoutComment(tokens[pos]).trim()) {
      pos++;
    }
    return tokens.slice(start, pos).join('');
  };
  const rows = [];
  let before = skip();
  while (pos < tokens.length) {
    if (tokens[pos++] !== callback) {
      return undefined;
    }
    const gap = skip();
    if (tokens[pos++] !== '(') {
      return undefined;
    }
    const result = readRow(tokens, pos, callback);
    if (
      !result ||
      (rows.length && result.row.length !== rows[0].fields.length)
    ) {
      return undefined;
    }
    const { row } = result;
    pos = result.pos;
    rows.push({ kind: 'CMacroRow', before, gap, fields: row });
    before = skip();
  }
  return rows.length ? { rows, tail: before } : undefined;
}

// The parsed fields are also the source of the preserved spelling, so a
// transformation cannot leave a second, stale copy of the table behind.
function replacementOf({ parameters, replacement, rows, tail }) {
  if (!rows) {
    return replacement;
  }
  const callback = parameters.slice(1, -1).trim();
  return (
    rows
      .map(({ before, gap, fields }) => {
        const args = fields.map(({ tokens }) => tokens.join('')).join(',');
        return `${before}${callback}${gap}(${args})`;
      })
      .join('') + tail
  );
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

function inlineDefinition({ name, parameters, rows }, replacement) {
  const tokens = tokensOf(replacement)?.map(withoutComment);
  if (
    !tokens ||
    !tokens.join('').trim() ||
    tokens.some((word) => [';', '{', '}'].includes(word)) ||
    rows?.length > 1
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
    case 'CHeaderConditional': {
      const argument = node.tokens.join('');
      return `#${node.directive}${argument ? ` ${argument}` : ''}`;
    }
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
    const { name, parameters, rows } = definition;
    if (strategy === 'inline') {
      const text = inlineDefinition(definition, replacementOf(definition));
      if (text) {
        return withComments(definition, text);
      }
    } else if (strategy !== 'preserve' && rows) {
      const values = rows.map(({ fields }) => fields.map(fieldText));
      if (
        values.length &&
        values.every(
          (row) =>
            row.length === values[0].length && row.length && row.every(Boolean)
        )
      ) {
        return withComments(definition, table(name, values, strategy, headers));
      }
    }
    if (strategy === 'preserve' || strategy === 'auto') {
      const replacement = replacementOf(definition);
      return `#define ${name}${parameters}${replacement ? ` ${replacement}` : ''}`;
    }
    throw new Error(`Cannot convert macro ${name} using ${strategy}`);
  });
  // Every branch needs the same support headers, including when the
  // first definition is hidden by a preprocessor flag.
  const first = meta.definitions.findIndex(
    (node) => node.kind === 'CDefine' || node.kind === 'CHeaderConditional'
  );
  definitions.splice(
    first,
    0,
    ...Array.from(headers, (header) => `#include <${header}>`)
  );
  return `${definitions.join('\n')}\n`;
}

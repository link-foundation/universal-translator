// Only independent, zero-filled integer rows with in-bounds scalar
// accesses have the same behavior as a row-major NewArray and Index.
// Keep the original token stream for the concrete syntax record.
import rules from '../../../data/runtime/rectangular-arrays.json' with { type: 'json' };
import { SyntaxError } from '../translation/source-syntax.js';

function literal(value) {
  if (value === '|') {
    return { type: 'newline', value: '\n' };
  }
  if (/^[A-Za-z]/u.test(value)) {
    return { type: 'name', value };
  }
  return { type: value === '0' ? 'number' : 'symbol', value };
}

function match(tokens, start, pattern, bindings) {
  let pos = start;
  for (const word of pattern) {
    const token = tokens[pos++];
    if (!token) {
      return false;
    }
    const { type, value } = token;
    if (word.startsWith('$')) {
      const integer = type === 'number' && /^\d+$/u.test(value);
      if (
        type !== 'name' &&
        (!integer || word === '$matrix' || word === '$loop')
      ) {
        return false;
      }
      bindings[word] ??= token;
    }
    const expected = bindings[word] ?? literal(word);
    if (type !== expected.type || value !== expected.value) {
      return false;
    }
  }
  return true;
}

function emit(result, template, bindings, first, last) {
  const start = result.length;
  for (const word of template.split(' ')) {
    const { type, value } = bindings[word] ?? literal(word);
    result.push({ type, value, line: first.line });
  }
  result[start].rawSpan = first.rawSpan;
  result.at(-1).rawSpan = last.rawSpan;
}

function freshStride(used) {
  let name = 'utstride';
  for (let n = 1; used.has(name); n++) {
    name = `utstride${n}`;
  }
  used.add(name);
  return literal(name);
}

function validateBindings(bindings, matrices, line) {
  const matrix = bindings.$matrix.value;
  const loop = bindings.$loop?.value;
  const dimensions = [bindings.$rows.value, bindings.$cols.value];
  if (
    dimensions.some((v) => matrices.has(v) || v === matrix || v === loop) ||
    matrix === loop ||
    matrices.has(matrix) ||
    matrices.has(loop)
  ) {
    throw new SyntaxError('Conflicting rectangular array bindings', line);
  }
  return matrix;
}

function shape(tokens, end, bindings, stride) {
  const next = tokens[end];
  if (
    next &&
    !['newline', 'comment', 'end'].includes(next.type) &&
    ![';', '}'].includes(next.value)
  ) {
    throw new SyntaxError(
      'Expected a standalone rectangular array constructor',
      next.line
    );
  }
  return { stride, dimensions: [bindings.$rows, bindings.$cols] };
}

function checkAccess(tokens, pos, access, bindings, matrices) {
  const { stride, dimensions } = matrices.get(tokens[pos].value);
  if (
    !match(tokens, pos, access, bindings) ||
    tokens[pos + access.length]?.value === '['
  ) {
    throw new SyntaxError(
      'Expected two scalar indices for a rectangular array',
      tokens[pos].line
    );
  }
  for (const [axis, index] of [bindings.$i, bindings.$j].entries()) {
    const bound = dimensions[axis];
    if (
      matrices.has(index.value) ||
      (index.type === 'number' &&
        bound.type === 'number' &&
        Number(index.value) >= Number(bound.value))
    ) {
      throw new SyntaxError('Invalid rectangular array index', index.line);
    }
  }
  bindings.$stride = stride;
}

function checkText(token, matrices) {
  if (token.type === 'text' && token.style && token.style !== 'plain') {
    for (const matrix of matrices.keys()) {
      if (token.value.includes(matrix)) {
        throw new SyntaxError(
          'Unsupported rectangular array interpolation',
          token.line
        );
      }
    }
  }
}

export function flattenRectangles(tokens, language) {
  const rule = rules[language];
  if (!rule) {
    return tokens;
  }
  const declaration = rule.declaration.split(' ');
  const access = rule.access.split(' ');
  const matrices = new Map();
  let used;
  const result = [];
  let previous = 0;
  for (let pos = 0; pos < tokens.length; pos++) {
    const token = tokens[pos];
    if (token.type !== 'name') {
      checkText(token, matrices);
      continue;
    }
    const indexed = matrices.has(token.value);
    const bindings = {};
    if (indexed) {
      checkAccess(tokens, pos, access, bindings, matrices);
    } else {
      if (!match(tokens, pos, declaration, bindings)) {
        continue;
      }
      const matrix = validateBindings(bindings, matrices, token.line);
      used ??= new Set(tokens.map(({ value }) => value));
      bindings.$stride = freshStride(used);
      matrices.set(
        matrix,
        shape(tokens, pos + declaration.length, bindings, bindings.$stride)
      );
    }
    for (let i = previous; i < pos; i++) {
      result.push(tokens[i]);
    }
    previous = pos + (indexed ? access : declaration).length;
    emit(
      result,
      indexed ? rule.index : rule.flat,
      bindings,
      token,
      tokens[previous - 1]
    );
    pos = previous - 1;
  }
  return previous ? result.concat(tokens.slice(previous)) : tokens;
}

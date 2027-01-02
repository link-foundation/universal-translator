import { macroInvocation, macroText } from './rattle-macros.js';
import { byteValue, byteLiteral } from './rattle-values.js';
import { invalid, characterText, callTypes, typeText } from './rattle-types.js';
import { escapeQuoted } from './runtime-operations.js';

// Keep pattern bindings separate from expressions. In particular, a
// constructor in a pattern does not call a function or consume an argument.
function patternList(parser, depth, mode, close, name) {
  const patterns = [];
  let comma = false;
  parser.skipLineEnds();
  while (!parser.is(close)) {
    if (
      mode === 'record' &&
      (parser.peek().type === 'name' ||
        (parser.peek().type === 'number' &&
          /^(?:0|[1-9]\d*)$/u.test(parser.peek().value))) &&
      parser.is(':', 1)
    ) {
      const field = parser.next().value;
      parser.expect(':');
      parser.skipLineEnds();
      patterns.push({
        kind: 'RattlePattern',
        mode: 'field',
        name: field,
        patterns: [readPattern(parser, depth + 1)],
      });
    } else {
      patterns.push(readPattern(parser, depth + 1));
    }
    parser.skipLineEnds();
    comma = parser.accept(',');
    if (!comma) {
      break;
    }
    parser.skipLineEnds();
  }
  parser.expect(close);
  if (mode === 'tuple' && patterns.length === 1 && !comma) {
    return { kind: 'RattlePattern', mode: 'group', patterns };
  }
  return { kind: 'RattlePattern', mode, ...(name && { name }), patterns };
}

function simplePattern(parser, depth) {
  if (parser.peek().type === 'macroTree') {
    return {
      kind: 'RattlePattern',
      mode: 'macro',
      value: macroInvocation(parser.next().value),
    };
  }
  if (parser.accept('[')) {
    return patternList(parser, depth, 'slice', ']');
  }
  if (parser.accept('(')) {
    return patternList(parser, depth, 'tuple', ')');
  }
  if (parser.peek().type === 'bytes') {
    return {
      kind: 'RattlePattern',
      mode: 'byte',
      value: byteValue(parser.next()),
    };
  }
  if (parser.peek().type === 'text') {
    const { value, quote } = parser.next();
    return {
      kind: 'RattlePattern',
      mode: quote === "'" ? 'character' : 'text',
      name: value,
    };
  }
  if (
    parser.peek().type === 'number' ||
    (parser.is('-') && parser.peek(1).type === 'number')
  ) {
    const sign = parser.accept('-') ? '-' : '';
    const name = sign + parser.next().value;
    if (!/^-?[0-9]+$/u.test(name)) {
      invalid('expected integer pattern');
    }
    return { kind: 'RattlePattern', mode: 'number', name };
  }
  return namedPattern(parser, depth);
}

function namedPattern(parser, depth) {
  let name = (parser.accept('::') ? '::' : '') + parser.expectName();
  while (parser.is('::') && parser.peek(1).type === 'name') {
    parser.next();
    name += `::${parser.expectName()}`;
  }
  const suffix = [];
  while (parser.is('::')) {
    if (parser.is('<', 1) || parser.is('<<', 1)) {
      if (suffix.at(-1)?.kind === 'RattlePatternTypes') {
        invalid('expected pattern member');
      }
      suffix.push({ kind: 'RattlePatternTypes', types: callTypes(parser) });
    } else {
      parser.next();
      suffix.push({ kind: 'RattlePatternMember', name: parser.expectName() });
    }
  }
  let result;
  if (parser.accept('(')) {
    result = patternList(parser, depth, 'variant', ')', name);
  } else if (parser.accept('{')) {
    result = patternList(parser, depth, 'record', '}', name);
  } else {
    result = {
      kind: 'RattlePattern',
      mode: suffix.length ? 'path' : 'name',
      name,
    };
  }
  return suffix.length ? { ...result, suffix } : result;
}

function rangeBound(bound) {
  if (
    !['name', 'number', 'character', 'byte'].includes(bound.mode) ||
    (bound.mode === 'byte' && !bound.value.single)
  ) {
    invalid('expected range bound');
  }
  return bound;
}

// A bare '..' in a list is a rest pattern. An inclusive range always
// needs an upper bound, even when the lower bound is omitted.
function rangePattern(parser, depth) {
  const atRange = () =>
    parser.peek().type === 'symbol' && (parser.is('..') || parser.is('..='));
  const lower = atRange() ? undefined : simplePattern(parser, depth);
  if (lower && !atRange()) {
    return lower;
  }
  const operator = parser.next().value;
  parser.skipLineEnds();
  if (
    operator === '..' &&
    !['text', 'bytes'].includes(parser.peek().type) &&
    [',', ']', '}', ')', '|', '=>', 'if', '@'].includes(parser.peek().value)
  ) {
    if (!lower) {
      return { kind: 'RattlePattern', mode: 'rest' };
    }
    if (lower.mode === 'number') {
      return { ...lower, mode: 'from' };
    }
    return {
      kind: 'RattlePattern',
      mode: 'range',
      operator,
      lower: rangeBound(lower),
    };
  }
  const upper = rangeBound(simplePattern(parser, depth));
  return {
    kind: 'RattlePattern',
    mode: 'range',
    operator,
    ...(lower && { lower: rangeBound(lower) }),
    upper,
  };
}

function rangePatternText({ operator, lower, upper }) {
  if (
    !['..', '..='].includes(operator) ||
    (!upper && (!lower || operator === '..='))
  ) {
    invalid('invalid range pattern');
  }
  const bound = (item) => (item ? patternText(rangeBound(item)) : '');
  return bound(lower) + operator + bound(upper);
}

function singlePattern(parser, depth) {
  if (depth >= 64) {
    invalid('pattern nesting limit');
  }
  if (
    ['ref', 'mut', '&'].some((word) => parser.is(word)) ||
    (parser.is('pin') && parser.peek(1).type === 'name')
  ) {
    let mode = parser.next().value;
    if (mode === 'pin' && parser.accept('const')) {
      mode = 'pin const';
    }
    return {
      kind: 'RattlePattern',
      mode,
      patterns: [singlePattern(parser, depth + 1)],
    };
  }
  const first = rangePattern(parser, depth);
  if (!parser.accept('@')) {
    return first;
  }
  if (first.mode !== 'name') {
    invalid('expected pattern binding');
  }
  return {
    kind: 'RattlePattern',
    mode: 'bind',
    name: first.name,
    patterns: [singlePattern(parser, depth + 1)],
  };
}

export function parameterBinding(parser) {
  if (
    parser.syntax.preserveBorrows &&
    (parser.peek().type === 'macroTree' ||
      parser.is('[') ||
      parser.is('(') ||
      parser.is('&') ||
      parser.is('ref') ||
      (parser.is('pin') && parser.peek(1).type === 'name') ||
      ['(', '{', '::', '@'].some((word) => parser.is(word, 1)))
  ) {
    const pattern = readPattern(parser);
    return { name: patternText(pattern), pattern };
  }
  return { name: parser.expectName() };
}

export function readPattern(parser, depth = 0) {
  const first = singlePattern(parser, depth);
  parser.skipNewlines();
  if (!parser.is('|')) {
    return first;
  }
  const patterns = [first];
  while (parser.accept('|')) {
    parser.skipNewlines();
    patterns.push(singlePattern(parser, depth));
    parser.skipNewlines();
  }
  return { kind: 'RattlePattern', mode: 'or', patterns };
}

function patternName(name) {
  if (
    !/^(?:::)?(?:r#)?[A-Za-z_]\w*(?:::(?:r#)?[A-Za-z_]\w*)*$/u.test(name ?? '')
  ) {
    invalid('expected pattern path');
  }
  return name;
}

function patternPath({ name, suffix = [] }) {
  let path = patternName(name);
  for (const segment of suffix) {
    path +=
      segment.kind === 'RattlePatternTypes'
        ? `::<${segment.types.map(typeText).join(', ')}>`
        : `::${patternName(segment.name)}`;
  }
  return path;
}

export function patternText(pattern) {
  const { mode, name, patterns = [] } = pattern;
  if (pattern.kind !== 'RattlePattern') {
    invalid('expected pattern');
  }
  const children = patterns.map(patternText);
  const items = children.join(', ');
  switch (mode) {
    case 'or':
      return children.join(' | ');
    case 'rest':
      return '..';
    case 'range':
      return rangePatternText(pattern);
    case 'byte':
      return byteLiteral(pattern.value);
    case 'slice':
      return `[${items}]`;
    case 'tuple':
      return `(${items}${children.length === 1 ? ',' : ''})`;
    case 'group':
      return `(${items})`;
    case 'path':
      return patternPath(pattern);
    case 'variant':
      return `${patternPath(pattern)}(${items})`;
    case 'record':
      return `${patternPath(pattern)} { ${items} }`;
    case 'field':
      return `${fieldName(name)}: ${items}`;
    default:
      return bindingText(pattern, items);
  }
}

function bindingText({ mode, name, value }, items) {
  switch (mode) {
    case 'macro':
      return macroText(value);
    case 'character':
      return characterText(name);
    case 'text':
      return `"${escapeQuoted(name, 'rust')}"`;
    case 'name':
      return patternName(name);
    case 'number':
    case 'from':
      if (!/^-?[0-9]+$/u.test(name)) {
        invalid('expected integer pattern');
      }
      return name + (mode === 'from' ? '..' : '');
    case 'bind':
      return `${patternName(name)} @ ${items}`;
    case '&':
      return `&${items}`;
    case 'pin const':
    case 'pin':
    case 'ref':
    case 'mut':
      return `${mode} ${items}`;
    default:
      invalid('unknown pattern');
  }
}

// Keep simple locals in the portable reader unless the case of a constant
// matters or a top-level let-else follows the initializer. The else of an
// if-expression follows a closing brace and belongs to the initializer.
function specialBinding(parser, name) {
  if (!parser.is('=', name + 1)) {
    return false;
  }
  if (/^[A-Z]/u.test(parser.peek(name).value)) {
    return true;
  }
  let depth = 0;
  let previous;
  for (let i = name + 2; parser.peek(i).type !== 'end'; i++) {
    const { type: kind, value } = parser.peek(i);
    if (kind === 'newline') {
      continue;
    }
    if (!depth && parser.is('else', i) && previous !== '}') {
      return true;
    }
    if (kind === 'symbol') {
      if (!depth && [';', ')', '}', ']'].includes(value)) {
        break;
      }
      if (['(', '{', '['].includes(value)) {
        depth++;
      } else if ([')', '}', ']'].includes(value)) {
        depth--;
      }
    }
    previous = kind === 'symbol' ? value : undefined;
  }
  return false;
}

export function patternDeclaration(parser) {
  if (!parser.is('let')) {
    return false;
  }
  const name = parser.is('mut', 1) ? 2 : 1;
  return (
    (parser.peek(name).type === 'name' &&
      [';', ':', '@'].includes(parser.peek(name + 1).value)) ||
    parser.peek(name).type === 'macroTree' ||
    specialBinding(parser, name) ||
    (parser.is('pin', 1) && parser.peek(2).type === 'name') ||
    ['(', '[', '&', 'ref', '_'].some((token) => parser.is(token, 1)) ||
    (parser.peek(1).type === 'name' &&
      (parser.is('(', 2) || parser.is('::', 2) || parser.is('{', 2)))
  );
}

function fieldName(name) {
  return /^(?:0|[1-9]\d*)$/u.test(name) ? name : patternName(name);
}

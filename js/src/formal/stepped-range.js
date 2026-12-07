import runtime from '../../../data/runtime/stepped-range.json' with { type: 'json' };
import { node, rewrite, walk } from '../meta/tree.js';
import { tokenize } from './lexer.js';
import { libraryEnd, topLevel } from './objpak-reader.js';
import { namesOf } from './real-printing.js';

const baseName = 'utIntegerRange';

function rangeRuntime(name, language) {
  return runtime.source
    .replaceAll('$RANGE$', name)
    .replaceAll(
      '$TYPE$',
      language === 'typescript' ? ': number | boolean' : ''
    );
}

export function rangeRuntimeLines(name, language) {
  return name ? rangeRuntime(name, language).split('\n') : [];
}

export function rangeRuntimeName(program, syntax) {
  if (!['javascript', 'typescript'].includes(syntax.id) || !syntax.forEach) {
    return undefined;
  }
  let stepped = false;
  walk(program, ({ kind, step }) => {
    stepped ||= kind === 'CountingLoop' && Boolean(step);
  });
  if (!stepped) {
    return undefined;
  }
  const used = namesOf(program, (name) => name);
  let candidate = baseName;
  for (let suffix = 2; used.has(candidate); suffix += 1) {
    candidate = `${baseName}${suffix}`;
  }
  return candidate;
}

// A generated call is the entire expression of a `for (let name of …)` header.
function loopHeaderCall(tokens, index) {
  const prefix = ['for', '(', 'let'];
  if (
    !prefix.every(
      (value, offset) => tokens[index - 5 + offset]?.value === value
    ) ||
    tokens[index - 2]?.type !== 'name' ||
    tokens[index - 1]?.value !== 'of' ||
    tokens[index + 1]?.value !== '('
  ) {
    return false;
  }
  return loopHeaderArguments(tokens, index + 2);
}

function loopHeaderArguments(tokens, start) {
  let depth = 1;
  let separators = 0;
  for (let at = start; at < tokens.length; at += 1) {
    const { type, value } = tokens[at];
    if (type !== 'symbol') {
      continue;
    }
    if (value === ',' && depth === 1) {
      separators += 1;
    }
    if ('([{'.includes(value)) {
      depth += 1;
    }
    if (')]}'.includes(value)) {
      depth -= 1;
    }
    if (depth === 0) {
      return separators === 2 && tokens[at + 1]?.value === ')';
    }
  }
  return false;
}

function usedOnlyInLoopHeaders(source, syntax, binding) {
  const tokens = tokenize(source, syntax).filter(
    ({ type }) => type !== 'comment' && type !== 'newline'
  );
  return tokens.every(
    (token, index) =>
      token.type !== 'name' ||
      token.value !== binding ||
      loopHeaderCall(tokens, index)
  );
}

export function rangeRuntimeSource(source, syntax) {
  const unchanged = { source, definitions: [], bindings: [] };
  if (!['javascript', 'typescript'].includes(syntax.id)) {
    return unchanged;
  }
  const heading =
    /^\/\/ Evaluate integer ranges lazily with exclusive bounds\.\r?\nfunction\* (utIntegerRange\d*)\(/m;
  const match = heading.exec(source);
  if (!match || !topLevel(source, match.index, syntax)) {
    return unchanged;
  }
  const [start, binding] = [match.index, match[1]];
  const end = libraryEnd(
    source,
    start,
    rangeRuntime(binding, syntax.id),
    syntax
  );
  if (end === undefined) {
    return unchanged;
  }
  const masked =
    source.slice(0, start) +
    source.slice(start, end).replace(/[^\r\n]/g, ' ') +
    source.slice(end);
  return usedOnlyInLoopHeaders(masked, syntax, binding)
    ? { source: masked, definitions: [[start, end]], bindings: [binding] }
    : unchanged;
}

export function recognizeSteppedRanges(program) {
  const { steppedRangeBindings, ...rest } = program;
  if (!steppedRangeBindings?.length) {
    return program;
  }
  return rewrite(rest, (current) => {
    const { variable, array, body } = current;
    if (
      current.kind !== 'ForEach' ||
      array?.kind !== 'Call' ||
      !steppedRangeBindings.includes(array.callee) ||
      array.arguments.length !== 3
    ) {
      return current;
    }
    const [start, end, step] = array.arguments;
    return node('CountingLoop', { variable, start, end, step, body });
  });
}

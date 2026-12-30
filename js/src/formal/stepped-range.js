import runtime from '../../../data/runtime/stepped-range.json' with { type: 'json' };
import { node, rewrite, walk } from '../meta/tree.js';
import { tokenize } from './lexer.js';
import { libraryEnd, topLevel } from './objpak-reader.js';
import { namesOf } from './real-printing.js';

const rangeName = (language) =>
  language === 'rust' ? 'ut_integer_range' : 'utIntegerRange';

export const literalSteppedTarget = (id) =>
  ['lua', 'julia', 'kotlin', 'scala', 'swift', 'r', 'ruby', 'rust'].includes(
    id
  );

export const luaRangeError =
  'Lua stepped ranges require literal integer bounds, a nonzero literal integer stride, and safe loop arithmetic';
export const juliaRangeError =
  'Julia stepped ranges require literal safe integer bounds and a nonzero literal safe integer stride';
export const kotlinRangeError =
  'Kotlin stepped ranges require literal Int bounds and a step magnitude between 1 and 2147483647';
export const scalaRangeError =
  'Scala stepped ranges require literal safe integer controls, a nonzero stride, and at most 2147483647 terms';
export const swiftRangeError =
  'Swift stepped ranges require literal safe integer bounds and a nonzero literal safe integer stride';
export const rubyRangeError =
  'Ruby numeric steps require literal safe integer controls and a nonzero stride; range steps must be positive';
export const rustRangeError =
  'Rust stepped ranges require literal safe integer bounds and a positive usize stride of at most 4294967295';
export const rRangeError =
  'R stepped sequences require integer controls between -2147483647 and 2147483647, a nonzero stride and a compatible direction';
export const descendingRangeError =
  'Descending ranges require literal integer bounds and a safe exclusive end';

export const isIntegerLiteral = ({ kind, type, value }) =>
  kind === 'Number' && type !== 'real' && Number.isSafeInteger(value);

export const isRustStride = (step) =>
  isIntegerLiteral(step) && step.value > 0 && step.value <= 4294967295;

export function rustSteppedHeader({ variable, start, end, step }, from) {
  const reversed = step.value < 0;
  const bound = literalRangeBound(start, end, step, reversed ? -1 : 0);
  const magnitude = { kind: 'Number', value: Math.abs(step.value) };
  if (bound === undefined || !isRustStride(magnitude)) {
    throw new Error(rustRangeError);
  }
  const range = reversed
    ? `(${bound}i64..=${from}).rev()`
    : `(${from}i64..${bound})`;
  return `for ${variable} in ${range}.step_by(${magnitude.value})`;
}

// Shift a literal boundary in the direction of iteration.
export function literalRangeBound(start, bound, step, adjustment) {
  if (![start, bound, step].every(isIntegerLiteral) || step.value === 0) {
    return undefined;
  }
  const shifted = bound.value + Math.sign(step.value) * adjustment;
  return Number.isSafeInteger(shifted) ? shifted : undefined;
}

export function rRangeBound(start, bound, step, inclusive) {
  const shifted = literalRangeBound(start, bound, step, inclusive ? 1 : -1);
  const last = inclusive ? bound.value : shifted;
  // R reserves the lowest signed 32-bit value for NA_INTEGER.
  return shifted !== undefined &&
    [start.value, last, step.value].every(
      (value) => Math.abs(value) <= 2147483647
    )
    ? shifted
    : undefined;
}

export const emptyRRange = (start, last, step) =>
  step > 0 ? start > last : start < last;

// A half-open Swift range traps when its upper bound is below the
// lower bound. Bind each expression once before clamping the upper bound.
export const swiftDynamicRange =
  '({ (lo: Int, hi: Int) in lo..<Swift.max(lo, hi) })';

// Groovy reverses a range whose end precedes its start. The implicit
// list parameter avoids colliding with the enclosing scope's names.
export const groovyDynamicRange = '({ it[0]..<it.max() })';

// R's colon operator counts down on reversed bounds. Evaluate both
// arguments once and produce an empty sequence when the interval is empty.
export const rDynamicRange =
  '(function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())';

// Colon and seq.int can create integer vectors even with double endpoints.
// In a wide program, widen the sequence before computing on its elements.
export function rLoopHeader(variable, range, syntax) {
  const values = syntax.numberSuffix ? range : `base::as.double(${range})`;
  return `for (${variable} in ${values})`;
}

export function rSteppedHeader({ variable, start, end, step }, syntax) {
  const last = rRangeBound(start, end, step, false);
  if (last === undefined) {
    throw new Error(rRangeError);
  }
  const seq = `base::seq.int(${start.value}L, ${last}L, by = ${step.value}L)`;
  // seq.int raises an error when the stride points away from the limit.
  const range = emptyRRange(start.value, last, step.value)
    ? `if (FALSE) ${seq} else base::integer()`
    : seq;
  return rLoopHeader(variable, range, syntax);
}

export function kotlinSteppedHeader({ variable, start, end, step }, from) {
  const descending = step.value < 0;
  // The minimum Int cannot be rewritten as a decremented inclusive limit.
  const useUntil = !descending && end.value === -2147483648;
  const adjustment = useUntil ? 0 : descending ? 1 : -1;
  const limit = kotlinRangeBound(start, end, step, adjustment);
  if (limit === undefined) {
    throw new Error(kotlinRangeError);
  }
  const progression = useUntil
    ? `${from} until ${limit}`
    : descending
      ? `${from} downTo ${limit}`
      : `${from}..${limit}`;
  return `for (${variable} in ${progression} step ${Math.abs(step.value)})`;
}

export function kotlinRangeBound(start, bound, step, adjustment = 0) {
  if (![start, bound, step].every(isIntegerLiteral)) {
    return undefined;
  }
  const max = 2147483647;
  const limit = bound.value + adjustment;
  const int = (value) => value >= -max - 1 && value <= max;
  return int(start.value) &&
    int(limit) &&
    step.value !== 0 &&
    Math.abs(step.value) <= max
    ? limit
    : undefined;
}

export function scalaRangeEnd(start, bound, step, inclusive = false) {
  if (![start, bound, step].every(isIntegerLiteral) || step.value === 0) {
    return undefined;
  }
  const direction = Math.sign(step.value);
  const end = bound.value + (inclusive ? direction : 0);
  if (!Number.isSafeInteger(end)) {
    return undefined;
  }
  // Both Range and NumericRange store the number of terms in an Int.
  const distance = (BigInt(end) - BigInt(start.value)) * BigInt(direction);
  const maxDistance = BigInt(Math.abs(step.value)) * 2147483647n;
  return distance <= maxDistance ? end : undefined;
}

export function luaRangeBound(start, bound, step, exclusive = false) {
  if (![start, bound, step].every(isIntegerLiteral) || step.value === 0) {
    return undefined;
  }
  const stride = step.value;
  const direction = Math.sign(stride);
  const last = exclusive ? bound.value - direction : bound.value;
  const end = exclusive ? bound.value : last + direction;
  const empty = stride > 0 ? start.value > last : start.value < last;
  // Lua 5.1 subtracts the stride before its first test and advances once
  // past the final iteration using double-precision arithmetic.
  if (![last, end, start.value - stride].every(Number.isSafeInteger)) {
    return undefined;
  }
  if (!empty) {
    // The limit need not lie on the progression. Compute the exact first
    // rejected index with integer arithmetic even if the distance is wide.
    const distance = BigInt(last) - BigInt(start.value);
    const next = BigInt(last) - (distance % BigInt(stride)) + BigInt(stride);
    if (!Number.isSafeInteger(Number(next))) {
      return undefined;
    }
  }
  return exclusive ? last : end;
}

function rangeRuntime(name, language) {
  return (runtime[language] ?? runtime.source)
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
  if (
    !['javascript', 'typescript', 'go', 'rust'].includes(syntax.id) ||
    !syntax.forEach
  ) {
    return undefined;
  }
  let stepped = false;
  walk(program, ({ kind, start, end, step }) => {
    if (kind === 'CountingLoop' && step) {
      stepped ||=
        syntax.id !== 'rust' || ![start, end, step].every(isIntegerLiteral);
    }
  });
  if (!stepped) {
    return undefined;
  }
  const used = namesOf(program, (name) => name);
  const baseName = rangeName(syntax.id);
  let candidate = baseName;
  for (let suffix = 2; used.has(candidate); suffix += 1) {
    candidate = `${baseName}${suffix}`;
  }
  return candidate;
}

export function emitSteppedLoop(writer, loop) {
  const { start, end, step, variable, body } = loop;
  const bounds = [start, end, step].map((value) => writer.expression(value));
  const call = `${writer.rangeIterator}(${bounds.join(', ')})`;
  const { header, discard } = rangeHeader(writer.id, loop, call);
  writer.openBlock(header);
  if (discard) {
    writer.line(`_ = ${variable}`);
  }
  writer.body(body);
  writer.closeBlock();
}

function rangeHeader(language, loop, call) {
  const { variable, body, start, end, step } = loop;
  if (!['go', 'rust'].includes(language)) {
    return { header: `for (let ${variable} of ${call})` };
  }
  if (
    [start, end, step].some((value) => value.type && value.type !== 'integer')
  ) {
    throw new Error('Stepped ranges require integer controls');
  }
  let read = false;
  let assigned = false;
  walk(body, (current) => {
    read ||= current.kind === 'Name' && current.name === variable;
    assigned ||= current.kind === 'Assignment' && current.name === variable;
  });
  return language === 'go'
    ? { header: `for _, ${variable} := range ${call}`, discard: !read }
    : { header: `for ${assigned ? 'mut ' : ''}${variable} in ${call}` };
}

// A generated call must be the entire iterable of a loop header.
function loopHeaderCall(tokens, index, language) {
  const pattern =
    language === 'go'
      ? ['for', '_', ',', null, ':=', 'range']
      : language === 'rust'
        ? ['for', null, 'in']
        : ['for', '(', 'let', null, 'of'];
  if (language === 'rust' && tokens[index - 3]?.value === 'mut') {
    pattern.splice(1, 0, 'mut');
  }
  const prefix = pattern.every((value, offset) => {
    const token = tokens[index - pattern.length + offset];
    return value === null ? token?.type === 'name' : token?.value === value;
  });
  if (!prefix || tokens[index + 1]?.value !== '(') {
    return false;
  }
  return loopHeaderArguments(
    tokens,
    index + 2,
    language === 'go' || language === 'rust' ? '{' : ')'
  );
}

function loopHeaderArguments(tokens, start, closing) {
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
      return separators === 2 && tokens[at + 1]?.value === closing;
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
      loopHeaderCall(tokens, index, syntax.id)
  );
}

export function rangeRuntimeSource(source, syntax) {
  const unchanged = { source, definitions: [], bindings: [] };
  if (!['javascript', 'typescript', 'go', 'rust'].includes(syntax.id)) {
    return unchanged;
  }
  const heading =
    /^\/\/ Evaluate integer ranges lazily with exclusive bounds\.\r?\n(?:function\*|func|fn) ((?:utIntegerRange|ut_integer_range)\d*)\(/m;
  const match = heading.exec(source);
  if (
    !match ||
    !match[1].startsWith(rangeName(syntax.id)) ||
    !topLevel(source, match.index, syntax)
  ) {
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
    const [first, ...remaining] = body.statements;
    // Go needs a read of an otherwise unused iteration variable.
    const discard =
      program.language === 'go' &&
      first?.kind === 'Assignment' &&
      first.name === '_' &&
      first.operator === '=' &&
      first.value.kind === 'Name' &&
      first.value.name === variable;
    return node('CountingLoop', {
      variable,
      start,
      end,
      step,
      body: discard ? { ...body, statements: remaining } : body,
    });
  });
}

export function literalSteppedHeader(writer, loop, from) {
  const { variable, start, end, step } = loop;
  if (writer.id === 'rust') {
    return rustSteppedHeader(loop, from);
  }
  if (writer.id === 'r') {
    return rSteppedHeader(loop, writer.syntax);
  }
  if (writer.id === 'ruby') {
    return rubySteppedHeader(writer, variable, from, start, end, step);
  }
  if (writer.id === 'swift') {
    return swiftSteppedHeader(writer, variable, from, start, end, step);
  }
  if (writer.id === 'scala') {
    return scalaSteppedHeader(variable, start, end, step);
  }
  if (writer.id === 'kotlin') {
    return kotlinSteppedHeader(loop, from);
  }
  const lua = writer.id === 'lua';
  const last = lua
    ? luaRangeBound(start, end, step, true)
    : literalRangeBound(start, end, step, -1);
  if (last === undefined) {
    throw new Error(lua ? luaRangeError : juliaRangeError);
  }
  const stride = writer.expression(step);
  return lua
    ? `for ${variable} = ${from}, ${last}, ${stride} do`
    : `for ${variable} in ${from}:${stride}:${last}`;
}

function swiftSteppedHeader(writer, variable, from, start, end, step) {
  if (writer.syntax.version === '1') {
    throw new Error('Swift 1 stepped ranges require a separate lowering');
  }
  const limit = literalRangeBound(start, end, step, 0);
  if (limit === undefined) {
    throw new Error(swiftRangeError);
  }
  return `for ${variable} in Swift.stride(from: ${from}, to: ${limit}, by: ${writer.expression(step)})`;
}

function rubySteppedHeader(writer, variable, from, start, end, step) {
  const last = literalRangeBound(start, end, step, -1);
  if (last === undefined) {
    throw new Error(rubyRangeError);
  }
  return `(${from}).step(${last}, ${writer.expression(step)}) do |${variable}|`;
}

function scalaSteppedHeader(variable, start, end, step) {
  const limit = scalaRangeEnd(start, end, step);
  if (limit === undefined) {
    throw new Error(scalaRangeError);
  }
  return `for (${variable} <- ${start.value}L until ${limit}L by ${step.value}L)`;
}

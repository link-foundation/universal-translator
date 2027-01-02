import { sourceOrigin, withOrigin } from '../translation/source-origins.js';
import { slotSpans } from './machine-stepped-range.js';
import { readMachineSymbol } from './names.js';

// Keep the original base immutable. Each bit squares the running result
// and a set bit multiplies it once more by the base.
export function powerCode(base, result, exponent, real) {
  const multiply = [real ? 'real-arithmetic' : 'arithmetic', 'multiply'];
  const load = ['load', result];
  const store = ['store', result];
  const initial =
    exponent === 0 ? [real ? 'push-real' : 'push', 1] : ['load', base];
  const code = [['store', base], initial, store];
  for (const bit of exponent.toString(2).slice(1)) {
    code.push(load, load, multiply);
    if (bit === '1') {
      code.push(['load', base], multiply);
    }
    code.push(store);
  }
  code.push(load);
  return code;
}

function readExponent(code, span, original) {
  if (original.first === original.last) {
    return 0;
  }
  let exponent = 1;
  for (let i = span.first + 1; i < span.last; i += 4) {
    exponent *= 2;
    if (code[i + 3]?.[0] === 'load') {
      exponent += 1;
      i += 2;
    }
    if (!Number.isSafeInteger(exponent)) {
      return;
    }
  }
  return exponent;
}

function resultLoad(code, start, span) {
  // LLVM materializes an enclosing literal at its first use, just
  // before loading this result. Only commute two literal pushes.
  const literal = (index) => ['push', 'push-real'].includes(code[index]?.[0]);
  const delayed = literal(start - 1) && literal(span.last - 1);
  const last = delayed ? span.last - 1 : span.last;
  return { delayed, last };
}

function matchesCode(expected, code, start, end) {
  return (
    expected.length === end - start &&
    expected.every(([op, arg], index) => {
      const actual = code[start + index];
      return actual?.[0] === op && actual[1] === arg;
    })
  );
}

// Recover the exponent from executable instructions. Verify the whole
// sequence and both slot lifetimes before replacing any instructions.
function matchPower(item, spans, base) {
  const { code } = item;
  const original = spans.get(base);
  if (!original) {
    return;
  }
  const start = original.first;
  const result = code[start + 2]?.[1];
  const span = spans.get(result);
  if (
    !span ||
    span.first !== start + 2 ||
    result < item.parameterCount ||
    !/^machine-factor\d+$/u.test(
      readMachineSymbol(item.slotNames[result] ?? '')
    ) ||
    original.last >= span.last
  ) {
    return;
  }
  const { delayed, last } = resultLoad(code, start, span);
  const exponent = readExponent(code, { first: span.first, last }, original);
  if (exponent === undefined) {
    return;
  }
  // CIL's mul opcode is shared by integer and floating operands.
  const floating = ['push-real', 'real-arithmetic'].includes(
    code[last - 2]?.[0]
  );
  const expected = powerCode(base, result, exponent, floating);
  if (delayed) {
    expected.splice(-1, 0, code[last]);
  }
  if (!matchesCode(expected, code, start, span.last + 1)) {
    return;
  }
  return {
    start,
    delayed,
    exponent,
    end: span.last + 1,
    real: floating || item.slotTypes?.[base] === 'real',
  };
}

export function foldPowers(item) {
  const candidates = item.slotNames.flatMap((name, slot) =>
    slot >= item.parameterCount &&
    /^machine-power\d+$/u.test(readMachineSymbol(name))
      ? [slot]
      : []
  );
  if (!candidates.length) {
    return item;
  }
  const spans = slotSpans(item.code);
  const matches = new Map();
  for (const slot of candidates) {
    const match = matchPower(item, spans, slot);
    if (match) {
      matches.set(match.start, match);
    }
  }
  if (!matches.size) {
    return item;
  }
  const code = [];
  for (let i = 0; i < item.code.length;) {
    const match = matches.get(i);
    if (!match) {
      code.push(item.code[i++]);
      continue;
    }
    const origin = sourceOrigin(item.code[i]);
    if (match.delayed) {
      code.splice(-1, 0, item.code[match.end - 2]);
    }
    code.push(
      withOrigin(['push', match.exponent], origin),
      withOrigin(
        [match.real ? 'real-arithmetic' : 'arithmetic', 'power'],
        origin
      )
    );
    i = match.end;
  }
  return { ...item, code };
}

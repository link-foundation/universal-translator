// A two-seed integer recurrence, indexed at the sum and absolute difference
// of two independent draws. Slots describe the full typed computation.
import rule from '../../../data/sqlite-lookup.json' with { type: 'json' };
import { sameMeaning } from './tree.js';

// A table cell has magnitude <= 10^6 + 32768 * (10^6 + 65536).
// Subtraction and the direct product are exact in both number systems.
export function validLookup(values) {
  const within = (key, min, max) => {
    const n = values[key];
    return Number.isInteger(n) && !Object.is(n, -0) && n >= min && n <= max;
  };
  return (
    within('@size', 2, 65536) &&
    within('@bound', 1, 32768) &&
    within('@trials', 1, 4096) &&
    within('@offset', 0, 1000000) &&
    within('@seed', 0, 1000000) &&
    2 * (values['@bound'] - 1) < values['@size']
  );
}

function bind(key, actual, bindings) {
  if (Object.hasOwn(bindings, key)) {
    return bindings[key] === actual;
  }
  if (
    key.startsWith('$') &&
    (typeof actual !== 'string' ||
      !actual ||
      Object.entries(bindings).some(
        ([id, v]) => id.startsWith('$') && v === actual
      ))
  ) {
    return false;
  }
  bindings[key] = actual;
  return true;
}

const layout = new Set([
  'mutable',
  'comments',
  'blankAfter',
  'elementsAssigned',
]);
export function capture(pattern, actual, bindings) {
  if (typeof pattern === 'string' && /^[@$]/u.test(pattern)) {
    return bind(pattern, actual, bindings);
  }
  if (!pattern || typeof pattern !== 'object') {
    return pattern === actual;
  }
  if (Array.isArray(pattern) && pattern.length !== actual?.length) {
    return false;
  }
  return (
    actual &&
    typeof actual === 'object' &&
    Object.entries(pattern).every(
      ([key, child]) => layout.has(key) || capture(child, actual[key], bindings)
    )
  );
}

export function liftPattern(pattern, bindings) {
  return JSON.parse(
    JSON.stringify(pattern, (_, value) => {
      if (typeof value !== 'string') {
        return value;
      }
      if (value.startsWith('$')) {
        return bindings[value] ?? value.slice(1);
      }
      return value.startsWith('@') ? bindings[value] : value;
    })
  );
}

export const liftLookup = (bindings) => liftPattern(rule.program, bindings);
export function planLookup(program) {
  const slots = {};
  // Check in both directions. Extra effects, even in a helper, invalidate
  // the match. The normalized result can then use fresh local names.
  if (
    program.functions?.length === 1 &&
    program.main?.statements?.length === 3 &&
    capture(rule.program, program, slots) &&
    validLookup(slots) &&
    sameMeaning(program, liftLookup(slots))
  ) {
    return Object.fromEntries(
      Object.entries(slots).filter(([key]) => key.startsWith('@'))
    );
  }
  return undefined;
}

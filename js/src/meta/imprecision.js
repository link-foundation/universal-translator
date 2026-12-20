// A source reading can lose information that a translation cannot recover.
// The imprecision field describes the loss. For prose, ambiguous means
// several readings and untranslated means no known reading. Alternatives
// counts those readings and probability gives the weight of the chosen one.
// For numbers typed as integers, truncated marks a fractional or nonfinite
// value and rounded marks an integer outside the safe range of binary64.
// Exact integers represented as decimal text need neither mark.
// Emitters ignore these annotations. A later pass keeps an existing text tag.

import { rewrite } from './tree.js';

// What a number typed as an integer loses, if anything.
function numberImprecision({ value, type }) {
  if (type !== 'integer' || typeof value !== 'number') {
    return undefined;
  }
  if (!Number.isInteger(value)) {
    return 'truncated';
  }
  return Number.isSafeInteger(value) ? undefined : 'rounded';
}

// Record numeric losses throughout a program.
export function markImprecision(meta) {
  return rewrite(meta, (current) => {
    if (current.kind !== 'Number' || typeof current.imprecision === 'string') {
      return current;
    }
    const imprecision = numberImprecision(current);
    return imprecision ? { ...current, imprecision } : current;
  });
}

import template from '../../../data/sqlite-indexed-array.json' with { type: 'json' };
import { asciiLowercase } from '../meta/names.js';
import {
  boundedIndexedArray,
  indexedBindings,
  indexedExpression,
  liftIndexedArray,
  validIndexedBindings,
  writeIndexedExpression,
} from '../meta/sqlite-indexed-array.js';
import { sameMeaning } from '../meta/tree.js';
import { tokenize } from './lexer.js';

const marker = 'ut_template_';
const slotPattern = /@([a-z]+)/gu;
const layout = (token) => ['newline', 'comment'].includes(token.type);

function nameSlot(parser, bindings, slot, fail) {
  const value = parser.expectName();
  const previous = bindings[slot];
  if (
    previous !== undefined &&
    asciiLowercase(previous) !== asciiLowercase(value)
  ) {
    fail(`inconsistent indexed recurrence column ${slot}`);
  }
  bindings[slot] ??= value;
}

function expressionSlot(parser, expressions, bindings, slot, fail) {
  const part = indexedExpression(slot, parser.expression(), bindings, true);
  if (!part || (expressions[slot] && !sameMeaning(expressions[slot], part))) {
    fail(`invalid indexed recurrence expression ${slot}`);
  }
  expressions[slot] ??= part;
}

export function readIndexedArray(parser, array, fail) {
  // The caller has consumed WITH RECURSIVE and the first relation header.
  const syntax = template
    .slice(1)
    .join('\n')
    .replaceAll(slotPattern, `${marker}$1`);
  const tokens = tokenize(syntax, parser.syntax);
  const bindings = { array };
  const expressions = {};
  for (const token of tokens) {
    if (layout(token) || token.type === 'end' || token.value === ';') {
      continue;
    }
    while (layout(parser.peek())) {
      parser.next();
    }
    if (token.type === 'name' && token.value.startsWith(marker)) {
      const slot = token.value.slice(marker.length);
      if (indexedBindings.includes(slot)) {
        nameSlot(parser, bindings, slot, fail);
      } else {
        expressionSlot(parser, expressions, bindings, slot, fail);
      }
    } else {
      const actual = parser.next();
      const match =
        token.type === 'name'
          ? asciiLowercase(actual.value) === asciiLowercase(token.value)
          : actual.value === token.value;
      if (
        actual.type !== token.type ||
        actual.quote !== token.quote ||
        !match
      ) {
        fail(`expected ${token.value} in the indexed recurrence`);
      }
    }
  }
  parser.endStatement();
  const plan = { bindings, expressions };
  if (!validIndexedBindings(bindings) || !boundedIndexedArray(plan)) {
    fail('expected a bounded indexed recurrence over distinct integer state');
  }
  return liftIndexedArray(plan);
}

export function writeIndexedArray({ bindings, expressions }, identifier) {
  const query = template
    .join('\n  ')
    .replaceAll(slotPattern, (_, slot) =>
      Object.hasOwn(bindings, slot)
        ? identifier(bindings[slot])
        : writeIndexedExpression(expressions[slot], identifier)
    );
  return `WITH RECURSIVE\n  ${query}`;
}

import template from '../../../data/sqlite-draw-loop.json' with { type: 'json' };
import { asciiLowercase } from '../meta/names.js';
import { canStopDrawLoop, liftDrawLoop } from '../meta/sqlite-draw-loop.js';
import { isRandomBound } from '../meta/runtime-operations.js';
import { tokenize } from './lexer.js';

const marker = 'ut_template_';
const slots = /@([a-z]+)/gu;
const layout = (token) => ['newline', 'comment'].includes(token.type);
const scalarKeywords = [
  'null',
  'true',
  'false',
  'current_date',
  'current_time',
  'current_timestamp',
];

function readSlot(parser, slot, bindings, values, fail) {
  if (Object.hasOwn(bindings, slot)) {
    const { quote } = parser.peek();
    const name = asciiLowercase(parser.expectName());
    if (
      name !== asciiLowercase(bindings[slot]) ||
      (!quote && scalarKeywords.includes(name))
    ) {
      fail(`inconsistent bounded draw loop column ${slot}`);
    }
    return;
  }
  const part = parser.expression();
  const { value } = part;
  if (slot !== 'stop' && !isRandomBound(part)) {
    fail(`invalid bounded draw loop limit ${slot}`);
  }
  if (
    part.kind !== 'Number' ||
    part.type === 'real' ||
    (Object.hasOwn(values, slot) && values[slot] !== value)
  ) {
    fail(`invalid bounded draw loop literal ${slot}`);
  }
  values[slot] = value;
}

export function readDrawLoop(parser, seed, fail) {
  const [ordinal, phase, sample] = seed.names;
  const bindings = { rows: seed.table, ordinal, phase, sample };
  const values = {};
  // WITH RECURSIVE and the relation header have already been consumed.
  const syntax = template.slice(1).join('\n').replaceAll(slots, `${marker}$1`);
  for (const token of tokenize(syntax, parser.syntax)) {
    if (layout(token) || token.type === 'end' || token.value === ';') {
      continue;
    }
    while (layout(parser.peek())) {
      parser.next();
    }
    if (token.type === 'name' && token.value.startsWith(marker)) {
      readSlot(
        parser,
        token.value.slice(marker.length),
        bindings,
        values,
        fail
      );
    } else {
      const actual = parser.next();
      if (
        actual.type !== token.type ||
        actual.quote !== token.quote ||
        asciiLowercase(actual.value) !== asciiLowercase(token.value)
      ) {
        fail(`expected ${token.value} in the bounded draw loop`);
      }
    }
  }
  parser.endStatement();
  if (!canStopDrawLoop(values.stop, values.first)) {
    fail('a bounded draw loop must have a reachable exit');
  }
  return liftDrawLoop({ ...values, sample });
}

function avoidSample(identifier, sample) {
  return asciiLowercase(sample) === identifier ? `${identifier}_` : identifier;
}

export function writeDrawLoop(plan, identifier) {
  const bindings = Object.fromEntries(
    ['rows', 'ordinal', 'phase'].map((slot) => [
      slot,
      identifier(avoidSample(`ut_draw_${slot}`, plan.sample)),
    ])
  );
  bindings.sample = identifier(plan.sample);
  return template
    .join('\n')
    .replaceAll(slots, (_, slot) => bindings[slot] ?? plan[slot]);
}

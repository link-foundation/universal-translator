import { planRecursion, readRecursion } from '../meta/sqlite-recursions.js';
import rule from '../../../data/sqlite-lookup.json' with { type: 'json' };
import { planLookup, validLookup, liftLookup } from '../meta/sqlite-lookup.js';
import { sourceTree } from '../translation/source-syntax.js';

const query = (table) => [...table, ...rule.samples, ''].join('\n');
const slot = /(@[a-z]+)/gu;

// Exactly one call per recursive sample. Materialization ensures both joins
// consume the same stream even when the query planner reorders the joins.
export function writeLookup(program, target) {
  if (target !== 'sql') {
    return;
  }
  const queryPlan = planRecursion(program);
  if (queryPlan) {
    return queryPlan.sql;
  }
  const values = planLookup(program);
  return values
    ? query(rule.stride).replaceAll(slot, (key) => values[key])
    : undefined;
}

function readSlots(source, table) {
  const parts = query(table).split(slot);
  const values = table === rule.increments ? { '@offset': 1 } : {};
  for (const part of parts) {
    if (part.startsWith('@')) {
      const match = /^(0|[1-9]\d{0,6})/u.exec(source);
      if (
        !match ||
        (Object.hasOwn(values, part) && values[part] !== Number(match[0]))
      ) {
        return undefined;
      }
      values[part] = Number(match[0]);
      source = source.slice(match[0].length);
    } else if (source.startsWith(part)) {
      source = source.slice(part.length);
    } else {
      return undefined;
    }
  }
  return !source && validLookup(values) ? values : undefined;
}

export function readLookup(source, target) {
  if (target !== 'sql') {
    return;
  }
  const recursive = readRecursion(source);
  if (recursive) {
    return parsed(source, target, recursive);
  }
  if (!source.startsWith('WITH RECURSIVE ut_table(')) {
    return undefined;
  }
  // With offset 1 the adjacent differences are 0,1,1,2,2,..., so the
  // one-step traversal computes the same table as the two-step recurrence.
  const values =
    readSlots(source, rule.stride) ?? readSlots(source, rule.increments);
  if (!values) {
    return undefined;
  }
  return parsed(source, target, liftLookup(values));
}
function parsed(source, target, program) {
  return {
    ...sourceTree(source, target, program),
    ...(program.imports?.length
      ? { program: { ...program, nativeByteText: true } }
      : {}),
    items: [...program.functions, ...program.main.statements],
  };
}

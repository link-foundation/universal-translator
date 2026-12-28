// Match semantic nodes after final layout. Spelling is deliberately absent
// from the matching rule: a print can become an echo, a sentence or instructions.
import { lowerSqlOutput } from '../meta/sql-values.js';
import { rewrite, walk } from '../meta/tree.js';
import {
  commentOrigins,
  expressionOrigins,
  inheritOrigin,
  sourceOrigin,
} from './source-origins.js';
import { mergeSpans, remapSpans, spanLines } from './source-spans.js';

const metadata = new Set([
  'type',
  'returnType',
  'mutable',
  'bindingMutable',
  'contentMutable',
  'syntax',
  'comments',
  'mainComments',
  'annotations',
  'parameterAnnotations',
  'trailing',
  'block',
  'blankAfter',
]);
const containers = new Set(['Program', 'Block', 'Blank']);

function ownedSpans(origins, source, lines, bytes) {
  const spans = mergeSpans(
    origins
      .filter((origin) => origin.source === source)
      .flatMap(
        (origin) =>
          origin.spans ??
          origin.lines.flatMap((row) => {
            const line = lines[row];
            return line && line.end > line.start + line.indent
              ? [[line.start + line.indent, line.end]]
              : [];
          })
      )
  );
  return spans.flatMap(([start, end]) => {
    const whitespace = (at) => [9, 10, 12, 13, 32].includes(bytes[at]);
    while (start < end && whitespace(start)) {
      start += 1;
    }
    while (end > start && whitespace(end - 1)) {
      end -= 1;
    }
    return start < end ? [[start, end]] : [];
  });
}

function collector(intern) {
  const identities = new Map();
  const identify = (key) => {
    if (!identities.has(key)) {
      identities.set(key, identities.size);
    }
    return identities.get(key);
  };
  return (tree, source) => {
    const result = new Map();
    const lines = spanLines(source);
    const bytes = new globalThis.TextEncoder().encode(source);
    const add = (key, spans, childrenOnly = false) => {
      if (!spans.length) {
        return;
      }
      if (!result.has(key)) {
        result.set(key, []);
      }
      result.get(key).push({ spans, childrenOnly });
    };
    const visit = (value) => {
      if (!value || typeof value !== 'object') {
        return identify(JSON.stringify(value));
      }
      if (Array.isArray(value)) {
        return identify(JSON.stringify(value.map(visit)));
      }
      const fields = Object.entries(value)
        // Match translated statement comments by occurrence on linked rows.
        .filter(
          ([key]) =>
            !metadata.has(key) && !(value.kind === 'Comment' && key === 'text')
        )
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, child]) => [key, visit(child)]);
      const key = identify(JSON.stringify(fields));
      if (value.kind && !containers.has(value.kind)) {
        const spans = ownedSpans(
          expressionOrigins(value),
          source,
          lines,
          bytes
        );
        if (globalThis.process?.env?.UT_TRACE_REGIONS === '1') {
          console.error(
            'region',
            key,
            value.kind,
            spans,
            sourceOrigin(value)?.spans
          );
        }
        add(
          key,
          spans,
          value.kind === 'Binary' && !sourceOrigin(value) && spans.length > 1
        );
      }
      // Comment translations can change every word. Their owner and ordinal
      // retain identity, including headers moved before function definitions.
      for (const field of ['comments', 'mainComments']) {
        commentOrigins(value[field]).forEach((origin, index) => {
          if (origin) {
            add(
              intern(`${key}:${field}:${index}`),
              ownedSpans([origin], source, lines, bytes)
            );
          }
        });
      }
      return key;
    };
    visit(tree);
    return result;
  };
}

// A direct SQLite helper can reorder or repeat equal arguments. Replay
// its substitutions only for a single returned arithmetic expression per
// function, with no statements inserted by the lowering pass.
function sqlIdentityHelpers(program) {
  if (!program.functions?.length) {
    return undefined;
  }
  const identities = new Set();
  for (const fn of program.functions) {
    const body = fn.body?.statements;
    if (body?.length !== 1 || body[0].kind !== 'Return') {
      return undefined;
    }
    const value = body[0].value;
    if (
      value?.kind === 'Name' &&
      fn.parameters.length === 1 &&
      value.name === fn.parameters[0].name
    ) {
      identities.add(fn.name);
    } else if (!['Binary', 'Unary'].includes(value?.kind)) {
      return undefined;
    }
  }
  return identities;
}

function inlinedSql(program) {
  const identities = sqlIdentityHelpers(program);
  if (!identities) {
    return undefined;
  }
  if (identities.size) {
    // Rewrite transfers the call's origin to the replacement root. Narrow
    // identity calls to their argument only on a private copy of main.
    const main = rewrite(program.main, (node) => node);
    walk(main, (part) => {
      if (
        part.kind === 'Call' &&
        identities.has(part.callee) &&
        part.arguments.length === 1
      ) {
        inheritOrigin(part, part.arguments[0]);
      }
    });
    program = { ...program, main };
  }
  const lowered = lowerSqlOutput(program, 'sql');
  return !lowered.functions?.length &&
    lowered.main?.statements?.length === program.main?.statements?.length
    ? lowered
    : undefined;
}

// Reuse whole arguments as well as leaves, but never adopt a synthesized
// range. Parameter references may disappear when calls are substituted.
function usesKnownOrigins(original, expanded) {
  const known = new Set(original.map(({ spans }) => JSON.stringify(spans)));
  return expanded.every(({ spans }) => known.has(JSON.stringify(spans)));
}

function readRegions(
  source,
  language,
  other,
  parseFragment,
  parsePartial,
  collect
) {
  try {
    const { program } = parseFragment(source, language);
    const entries = collect(program, source);
    const lowered = other === 'sql' && inlinedSql(program);
    if (lowered) {
      for (const [key, groups] of collect(lowered, source)) {
        const original = entries.get(key);
        if (original && usesKnownOrigins(original, groups)) {
          entries.set(key, groups);
        }
      }
    }
    return entries;
  } catch {
    // Partial recovery has already established which fragments are readable.
    // Reuse its bounded segmentation, then map dedented fragments back by line.
    const result = new Map();
    const after = spanLines(source);
    for (const part of parsePartial(source, language).parts) {
      if (part.status !== 'read') {
        continue;
      }
      const before = spanLines(part.source);
      const positions = before.map((_, row) => part.start + row + 1);
      const entries = collect(
        parseFragment(part.source, language).program,
        part.source
      );
      for (const [key, groups] of entries) {
        if (!result.has(key)) {
          result.set(key, []);
        }
        result.get(key).push(
          ...groups.map(({ spans, childrenOnly }) => ({
            spans: remapSpans(spans, before, after, positions),
            childrenOnly,
          }))
        );
      }
    }
    return result;
  }
}

function rowAt(lines, byte) {
  let low = 0;
  let high = lines.length;
  while (low + 1 < high) {
    const middle = (low + high) >>> 1;
    if (lines[middle].start <= byte) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return low;
}

function append(rows, row, value) {
  if (!rows.has(row)) {
    rows.set(row, []);
  }
  rows.get(row).push(value);
}

// Keep the spans of one occurrence together on each instruction row.
function occurrencesByRow(groups, lines) {
  const rows = new Map();
  for (const [index, { spans, childrenOnly }] of groups.entries()) {
    const current = new Map();
    for (const span of spans) {
      append(current, rowAt(lines, span[0]), span);
    }
    for (const [row, group] of current) {
      append(rows, row, { index, spans: group, childrenOnly });
    }
  }
  return rows;
}

function matchRow(sources, targets, add) {
  sources.forEach(({ spans, childrenOnly }, i) => {
    const candidates =
      sources.length === targets.length ? [targets[i]] : targets;
    for (const candidate of candidates) {
      if (childrenOnly && candidate.childrenOnly) {
        continue;
      }
      for (const left of spans) {
        for (const right of candidate.spans) {
          add(left, right);
        }
      }
    }
  });
}

// A single row can split into several rows, or several can merge into one.
// Pool only exclusive neighbors and preserve tree traversal order. A single
// occurrence may own multiple instructions in that pool.
function matchSplits(one, many, links, reverse, add) {
  for (const [row, neighbors] of links) {
    if (
      neighbors.length < 2 ||
      neighbors.some((n) => reverse.get(n).length !== 1)
    ) {
      continue;
    }
    const pooled = new Map();
    for (const neighbor of neighbors) {
      for (const { index, spans, childrenOnly } of many.get(neighbor)) {
        if (!pooled.has(index)) {
          pooled.set(index, { index, spans: [], childrenOnly });
        }
        pooled.get(index).spans.push(...spans);
      }
    }
    const groups = one.get(row);
    if (pooled.size === groups.length) {
      matchRow(
        groups,
        [...pooled.values()].sort((a, b) => a.index - b.index),
        add
      );
      one.delete(row);
    }
  }
}

function matchUnequal(left, right, related, add) {
  const forward = new Map();
  const reverse = new Map();
  for (const a of left.keys()) {
    for (const b of related.get(a) ?? []) {
      if (right.has(b)) {
        append(forward, a, b);
        append(reverse, b, a);
      }
    }
  }
  matchSplits(left, right, forward, reverse, add);
  matchSplits(right, left, reverse, forward, (b, a) => add(a, b));
  for (const [a, groups] of left) {
    for (const b of forward.get(a) ?? []) {
      if (right.has(b)) {
        matchRow(groups, right.get(b), add);
      }
    }
  }
}

function matchEntries(before, after, related, sourceLines, targetLines, add) {
  const match = (source, target) => {
    // Ownership varies by occurrence. Two synthetic binary nodes contain
    // only their children, so a Cartesian product would cross-link operands.
    if (source.childrenOnly && target.childrenOnly) {
      return;
    }
    for (const left of source.spans) {
      const rows = related.get(rowAt(sourceLines, left[0]));
      for (const right of target.spans) {
        if (rows?.has(rowAt(targetLines, right[0]))) {
          add(left, right);
        }
      }
    }
  };
  for (const [key, sources] of before) {
    const targets = after.get(key);
    if (!targets) {
      continue;
    }
    if (sources.length === targets.length) {
      sources.forEach((spans, i) => match(spans, targets[i]));
      continue;
    }
    // Inlining can change global counts. Pair equal repetitions in semantic
    // order across linked rows, retaining genuine expansions.
    matchUnequal(
      occurrencesByRow(sources, sourceLines),
      occurrencesByRow(targets, targetLines),
      related,
      add
    );
  }
}

export function createRegionMapper({ parseFragment, parsePartial }) {
  return (source, target, from, to, lineMap) => {
    const comments = new Map();
    const collect = collector((key) => {
      if (!comments.has(key)) {
        comments.set(key, `comment:${comments.size}`);
      }
      return comments.get(key);
    });
    const sourceLines = spanLines(source);
    const targetLines = spanLines(target);
    const related = new Map();
    for (const [a, b] of lineMap) {
      if (!related.has(a)) {
        related.set(a, new Set());
      }
      related.get(a).add(b);
    }
    const result = new Map();
    const covered = new Set();
    const add = (left, right) => {
      const source = { start: left[0], end: left[1] };
      const target = { start: right[0], end: right[1] };
      if (source.start < source.end && target.start < target.end) {
        result.set(`${left}:${right}`, { source, target });
        covered.add(
          `${rowAt(sourceLines, source.start)}:${rowAt(targetLines, target.start)}`
        );
      }
    };
    try {
      const before = readRegions(
        source,
        from,
        to,
        parseFragment,
        parsePartial,
        collect
      );
      const after = readRegions(
        target,
        to,
        from,
        parseFragment,
        parsePartial,
        collect
      );
      matchEntries(before, after, related, sourceLines, targetLines, add);
    } catch {
      // Custom reader/writer stages may intentionally use unrelated grammars.
      // Their recorded line ownership still supplies valid coarse regions.
    }
    for (const [a, b] of lineMap) {
      const left = sourceLines[a];
      const right = targetLines[b];
      if (left && right && !covered.has(`${a}:${b}`)) {
        add(
          [left.start + left.indent, left.end],
          [right.start + right.indent, right.end]
        );
      }
    }
    return [...result.values()].sort(
      (a, b) =>
        a.source.start - b.source.start ||
        a.source.end - b.source.end ||
        a.target.start - b.target.start ||
        a.target.end - b.target.end
    );
  };
}

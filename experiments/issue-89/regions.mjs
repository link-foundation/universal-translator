// Follow declarations and repeated calls through the final target spelling.
import assert from 'node:assert/strict';
import {
  createTranslator,
  languages,
  machineTargetIds,
  naturalLanguageIds,
  queryLanguageIds,
} from '../../js/src/index.js';
import { createRegionMapper } from '../../js/src/translation/region-map.js';
import { versionsOf } from '../../js/src/formal/versions.js';

const translator = createTranslator();
const groups = {
  formal: Object.keys(languages).filter((id) => !queryLanguageIds.includes(id)),
  editions: Object.keys(languages).flatMap((id) =>
    versionsOf(id).map(({ version }) => `${id}@${version}`)
  ),
  natural: naturalLanguageIds(),
  machine: machineTargetIds,
  query: queryLanguageIds,
};
const translate = (source, from, to) =>
  translator.translatePartial(source, from, to, { layout: 'target' });
const pairs = ['beta, alpha', 'alpha, beta', 'beta, alpha', 'alpha, alpha'];
function probe(call) {
  return [
    ...(call ? ['function delta(a, b) {', '    return a - b;', '}'] : []),
    'const alpha = 17;',
    'const beta = 23;',
    ...pairs.map(
      (pair) =>
        `console.log(${call ? `delta(${pair})` : pair.replace(', ', ' - ')});`
    ),
    '',
  ].join('\n');
}

function spans(text) {
  const bytes = Buffer.from(text);
  const rows = text.split('\n');
  const row = ({ start, end }) => {
    assert.ok(
      start >= 0 && start < end && end <= bytes.length,
      'range outside text'
    );
    const slice = bytes.subarray(start, end);
    assert.ok(
      slice.toString().trim() && Buffer.from(slice.toString()).equals(slice),
      'empty or split UTF-8'
    );
    return bytes.subarray(0, start).toString().split('\n').length - 1;
  };
  return { rows, row };
}
function verify(source, result) {
  const before = spans(source);
  const after = spans(result.text);
  const links = new Set(result.lineMap.map(([a, b]) => `${a}:${b}`));
  const covered = new Set();
  for (const { source: left, target: right } of result.regionMap) {
    const key = `${before.row(left)}:${after.row(right)}`;
    assert.ok(links.has(key), `region with no line ${key}`);
    covered.add(key);
  }
  for (const [a, b] of result.lineMap) {
    assert.ok(
      before.rows[a] !== undefined && after.rows[b] !== undefined,
      'line outside text'
    );
    if (before.rows[a].trim() && after.rows[b].trim()) {
      assert.ok(covered.has(`${a}:${b}`), 'line with no region');
    }
  }
  return result;
}

const equal = (a, b) => a.start === b.start && a.end === b.end;
// The JavaScript samples use ASCII. Reference offsets are byte offsets there.
// Require the exact occurrence after joining on an intermediate byte range.
function referenceCount(source, forward, inverse) {
  const refs = (text) =>
    [...text.matchAll(/alpha|beta/gu)]
      .slice(2)
      .map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const actual = refs(inverse.text);
  const expected = refs(source);
  assert.equal(actual.length, expected.length);
  let count = 0;
  for (const [i, ref] of expected.entries()) {
    const exact = forward.regionMap.filter((p) => equal(p.source, ref));
    if (!exact.length) {
      continue;
    }
    const back = inverse.regionMap.filter(
      (p) =>
        exact.some((q) => equal(p.source, q.target)) &&
        actual.some((r) => equal(r, p.target))
    );
    assert.ok(
      back.length > 0 && back.every((p) => equal(p.target, actual[i])),
      `reference occurrence ${i}`
    );
    count++;
  }
  return count;
}

function chain(id, fields = false) {
  const expression = fields
    ? '`a=${alpha}, b=${beta}, diff=${alpha - alpha}`'
    : 'alpha - beta + alpha - alpha';
  const source = `const alpha = 17;\nconst beta = 23;\nconsole.log(${expression});\n`;
  const forward = verify(source, translate(source, 'javascript', id));
  const inverse = verify(
    forward.text,
    translate(forward.text, id, 'javascript')
  );
  assert.ok(forward.complete && inverse.complete);
  const references = referenceCount(source, forward, inverse);
  assert.equal(references, 4);
  return { references };
}

function check(id, call) {
  const source = probe(call);
  const forward = verify(source, translate(source, 'javascript', id));
  assert.ok(forward.complete, 'incomplete writer');
  const inverse = verify(
    forward.text,
    translate(forward.text, id, 'javascript')
  );
  assert.ok(inverse.complete, 'incomplete reader');
  // SQL expands this side-effect-free helper in the query. Keep checking
  // the original argument positions and lines against the inlined uses.
  const inline = call && queryLanguageIds.includes(id);
  const statements = inline ? probe(false).trim().split('\n') : null;
  const out = inverse.text.split('\n');
  let previous = -1;
  const expansion = [];
  let shared = 0;
  for (const [i, line] of source.trim().split('\n').entries()) {
    if (call && i < 3) {
      continue;
    }
    const expected = out.indexOf(
      inline ? statements[i - 3] : line,
      previous + 1
    );
    assert.ok(expected > previous, `missing statement ${line}`);
    previous = expected;
    const intermediate = forward.lineMap
      .filter(([a]) => a === i)
      .map(([, k]) => k);
    const targets = inverse.lineMap
      .filter(([k]) => intermediate.includes(k))
      .map(([, j]) => j);
    assert.ok(targets.includes(expected), `lost statement ${line}`);
    for (const k of intermediate) {
      const owners = forward.lineMap.filter(([, j]) => k === j).map(([a]) => a);
      if (owners.length > 1) {
        shared++;
        continue;
      }
      assert.ok(
        inverse.lineMap.every(([a, j]) => a !== k || j === expected),
        `crossed statement ${line}`
      );
    }
    expansion.push(intermediate.length);
  }
  const references = referenceCount(source, forward, inverse);
  assert.equal(references, pairs.length * 2, 'missing exact argument mappings');
  return {
    shared,
    expansion,
    references,
    regions: [forward.regionMap.length, inverse.regionMap.length],
  };
}

// Inlining duplicates the helper literal. Two subtractions sharing one
// source line must still compose to four distinct operands.
function inlinedLiterals(id) {
  const source = [
    'function delta(a, b) {',
    '    return a - b + 17;',
    '}',
    'const alpha = 17;',
    'const beta = 23;',
    'console.log(delta(alpha, beta));',
    'console.log(delta(beta, alpha));',
    'console.log(17 - 17);',
    'console.log(17 - 17); console.log(17 - 17);',
    '',
  ].join('\n');
  const forward = verify(source, translate(source, 'javascript', id));
  const inverse = verify(
    forward.text,
    translate(forward.text, id, 'javascript')
  );
  assert.ok(forward.complete && inverse.complete);
  // Reverse the same layout as well. The normal JavaScript writer splits
  // the two prints, so its output alone cannot test merging into one row.
  const merged = createRegionMapper(translator)(
    forward.text,
    source,
    id,
    'javascript',
    forward.lineMap.map(([a, b]) => [b, a])
  );
  assert.deepEqual(
    new Set(merged),
    new Set(
      forward.regionMap.map(({ source, target }) => ({
        source: target,
        target: source,
      }))
    )
  );
  const literals = (text) =>
    [...text.matchAll(/\b17\b/gu)].map((m) => ({
      start: m.index,
      end: m.index + 2,
    }));
  const intermediate = literals(forward.text);
  const outputs = literals(inverse.text);
  assert.equal(outputs.length, 9);
  const links = literals(source).map((ref) =>
    forward.regionMap
      .filter(
        (p) =>
          equal(p.source, ref) && intermediate.some((r) => equal(r, p.target))
      )
      .flatMap((p) =>
        inverse.regionMap
          .filter((q) => equal(q.source, p.target))
          .map((q) => outputs.findIndex((r) => equal(r, q.target)))
          // Broader expressions can share the literal’s instruction origin.
          .filter((i) => i >= 0)
      )
  );
  assert.deepEqual(links, [[1, 2], [0], [3], [4], [5], [6], [7], [8]]);
  return { links, reversed: merged.length };
}

// Substitution changes the number and order of occurrences, even when
// arguments have identical spellings. Join on exact intermediate ranges.
function reorderedArguments(id, compound = false) {
  const source = [
    compound
      ? 'function delta(alpha, beta) { return beta - alpha + beta; }'
      : 'function delta(a, b) { return b - a + b; }',
    'const alpha = 17;',
    'const beta = 23;',
    'console.log(delta(alpha, alpha));',
    'console.log(delta(beta, alpha));',
    compound
      ? 'console.log(delta(0 - alpha, 0 - alpha));'
      : 'console.log(delta(17, 17));',
    '',
  ].join('\n');
  const forward = verify(source, translate(source, 'javascript', id));
  const inverse = verify(
    forward.text,
    translate(forward.text, id, 'javascript')
  );
  assert.ok(forward.complete && inverse.complete);
  const operands = (text) =>
    [...text.matchAll(/\b(?:alpha|beta|17|0)\b/gu)]
      .filter((m) => m.index >= text.indexOf('console.log'))
      .map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const targets = operands(inverse.text);
  assert.equal(targets.length, compound ? 12 : 9);
  const links = operands(source).map((ref) => {
    const rows = forward.regionMap.filter((p) => equal(p.source, ref));
    return targets.flatMap((target, index) =>
      inverse.regionMap.some(
        (q) =>
          equal(q.target, target) && rows.some((p) => equal(p.target, q.source))
      )
        ? [index]
        : []
    );
  });
  assert.deepEqual(
    links,
    compound
      ? [[1], [0, 2], [4], [3, 5], [8], [9], [6, 10], [7, 11]]
      : [[1], [0, 2], [4], [3, 5], [7], [6, 8]]
  );
  return { links };
}

function partial(id, group) {
  const source = 'console.log(17);\r\nconst broken = ;\r\nconsole.log(17);\r\n';
  const run = () => translate(source, 'javascript', id);
  if (group === 'machine') {
    assert.throws(run, /line 2/u);
    return { policy: 'whole program' };
  }
  const r = verify(source, run());
  assert.equal(r.complete, false);
  assert.deepEqual(
    r.errors.map((e) => e.line),
    [2]
  );
  const rows = r.text.split('\n');
  const owners = r.lineMap.map(([i, j]) => [i, rows[j]]);
  assert.ok(
    owners.some(([i, line]) => i === 1 && line.includes('const broken = ;')),
    'missing diagnostic'
  );
  const writes = rows.flatMap((line, j) => (line.includes('17') ? [j] : []));
  assert.equal(writes.length, 2, 'expected two prints');
  for (const [index, row] of writes.entries()) {
    assert.deepEqual(
      r.lineMap.filter(([, j]) => row === j).map(([i]) => i),
      [2 * index]
    );
  }
  assert.ok(
    owners.every(([i, line]) => !line.includes('const broken = ;') || i === 1)
  );
  const extra = owners.filter(
    ([i, line]) => i !== 1 && !line.includes('17')
  ).length;
  assert.equal(extra, 0, 'unexpected fallback owner');
  return {
    policy: 'recovered',
    regions: r.regionMap.length,
    extra,
  };
}

for (const [group, ids] of Object.entries(groups)) {
  for (const id of ids) {
    const cases = {
      arithmetic: () => check(id, false),
      chain: () => chain(id),
      fields: () => chain(id, true),
      partial: () => partial(id, group),
      call: () => check(id, true),
    };
    if (id === 'sql') {
      cases.inlinedLiterals = () => inlinedLiterals(id);
      cases.reorderedArguments = () => reorderedArguments(id);
      cases.compoundArguments = () => reorderedArguments(id, true);
    }
    for (const [sample, run] of Object.entries(cases)) {
      const key = { group, id, sample };
      try {
        console.log(JSON.stringify({ ...key, ...run() }));
      } catch (e) {
        console.log(JSON.stringify({ ...key, error: e.message.slice(0, 160) }));
        process.exitCode = 1;
      }
    }
  }
}

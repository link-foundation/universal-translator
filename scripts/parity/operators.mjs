import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withRealOperands } from '../../js/src/formal/numbers.js';
import { machineTargetIds } from '../../js/src/formal/machine-targets.js';
import { recognizeTextReceivers } from '../../js/src/formal/runtime-operations.js';
import { concatenationOperator } from '../../js/src/formal/rules.js';
import { createDirectionTranslator } from '../../js/src/translator.js';
import { selectShard } from '../shard-selection.mjs';
import { createTranslator } from '../../js/src/index.js';
import { ontology, reaches, termsUnder } from '../../js/src/meta/ontology.js';
import { normalizeSourceIntegerZero } from '../../js/src/meta/integer-arithmetic.js';
import { meaningDifference } from '../../js/src/meta/tree.js';
import { splitVersion } from '../../js/src/meta/language-id.js';

const samples = JSON.parse(
  readFileSync(
    new URL('../../rust/tests/fixtures/operator-samples.json', import.meta.url),
    'utf8'
  )
);

function choices(sort) {
  if (sort === 'number') {
    return ['integer', 'real'];
  }
  assert.ok(Object.hasOwn(samples, sort), `Missing scalar domain for ${sort}`);
  return [sort];
}

function tuples(sorts, surface) {
  // Polymorphic equality compares like scalars. The C++ shift forms
  // share a surface with stream operations and need integral operands.
  if (sorts.includes('any')) {
    assert.deepEqual(sorts, ['any', 'any']);
    const types = surface.length ? ['integer'] : Object.keys(samples);
    return types.map((type) => [type, type]);
  }
  return sorts.reduce(
    (rows, sort) =>
      rows.flatMap((row) => choices(sort).map((type) => [...row, type])),
    [[]]
  );
}

export function* operatorProbes() {
  for (const operator of termsUnder('operator')) {
    if (['unary-operator', 'binary-operator'].includes(operator)) {
      continue;
    }
    const { keys } = ontology().get(operator);
    const values = (key) =>
      keys
        .filter((entry) => entry.key === key)
        .flatMap((entry) => entry.values);
    const sorts = values('operands');
    const surface = values('surface');
    const unary = reaches(operator, 'unary-operator');
    assert.ok(unary || reaches(operator, 'binary-operator'), operator);
    assert.equal(sorts.length, unary ? 1 : 2, operator);
    const [result] = values('yields');
    for (const operands of tuples(sorts, surface)) {
      const type = ['number', 'any'].includes(result)
        ? operands.includes('real')
          ? 'real'
          : 'integer'
        : result;
      assert.ok(Object.hasOwn(samples, type), operator);
      yield { operator, operands, type, surface };
    }
  }
}

export function probeProgram({ operator, operands, type }) {
  const statements = [];
  const [left, right] = operands.map((sort, index) => {
    const [kind, first, second] = samples[sort];
    const value = { kind, value: index ? second : first, type: sort };
    // A literal exponent distinguishes positive integer powers from
    // variable exponents. A named base keeps unary minus from folding.
    if (index) {
      return value;
    }
    const name = 'base';
    statements.push({
      kind: 'Declaration',
      name,
      value,
      mutable: false,
      type: sort,
    });
    return { kind: 'Name', name, type: sort };
  });
  const value = right
    ? { kind: 'Binary', operator, left, right, type }
    : { kind: 'Unary', operator, operand: left, type };
  statements.push({ kind: 'Print', value, newline: true });
  return {
    kind: 'Program',
    comments: [],
    imports: [],
    functions: [],
    main: { kind: 'Block', statements },
  };
}

export function operatorProfiles(translator) {
  return [...translator.languages(), ...translator.naturalLanguages()].flatMap(
    ({ id, versions = [] }) => [
      id,
      ...versions.map(({ version }) => `${id}@${version}`),
    ]
  );
}

function expectedProgram(program, probe, value) {
  if (probe.operator === 'concatenate') {
    return concatenationOperator(program);
  }
  // Some readers keep native equality. Others compare the ordered text
  // arguments and test the integer result against zero. Match the whole tree.
  if (
    ['equal', 'notEqual'].includes(probe.operator) &&
    probe.operands.every((type) => type === 'text') &&
    value?.left?.kind === 'TextCompare'
  ) {
    return recognizeTextReceivers(program);
  }
  return program;
}

function typedOperands(value) {
  if (value.kind === 'Interpolation') {
    return value.parts;
  }
  if (value.kind === 'Unary') {
    return [value.operand];
  }
  if (value.left.kind === 'TextCompare') {
    assert.equal(value.left.type, 'integer');
    assert.equal(value.right.type, 'integer');
    return value.left.arguments;
  }
  return [value.left, value.right];
}

// A typed writer may have to spell the exact integer literal 2 as 2.0.
// Only that literal can change type, and only on the real operation that
// requires it. Meaning, declared variables and the result stay independent.
function promotesLiteral(profile, probe, expression, origin) {
  const { id } = splitVersion(profile);
  const input = origin?.meta.main.statements.at(-1).value;
  return (
    input?.right?.type === 'real' ||
    (machineTargetIds.includes(id) && probe.operator !== 'power') ||
    id === 'agda' ||
    withRealOperands(expression, { id }).right.type === 'real'
  );
}

function expectedTypes(profile, probe, program, value, origin) {
  const expression = program.main.statements.at(-1).value;
  const literal = expression.right;
  if (
    literal?.kind !== 'Number' ||
    literal.type !== 'integer' ||
    !Number.isSafeInteger(literal.value) ||
    value.right?.kind !== 'Number' ||
    value.right.type !== 'real' ||
    value.right.value !== literal.value ||
    (probe.operands[0] !== 'real' && probe.operator !== 'realDivide')
  ) {
    return probe.operands;
  }
  return promotesLiteral(profile, probe, expression, origin)
    ? [probe.operands[0], 'real']
    : probe.operands;
}

function writeProbe(translator, profile, probe, origin) {
  if (!origin) {
    return translator.fromMeta(probeProgram(probe), profile);
  }
  if (origin.translate) {
    return origin.translate(origin.source, origin.from, profile);
  }
  return translator.fromMeta(globalThis.structuredClone(origin.meta), profile, {
    from: origin.from,
  });
}

function roundTrip(translator, profile, probe, origin) {
  const program = probeProgram(probe);
  let stage = 'write';
  try {
    const source = writeProbe(translator, profile, probe, origin);
    assert.ok(source.trim(), 'empty output');
    stage = 'read';
    const actual = translator.toMeta(source, profile);
    stage = 'meaning';
    let value = actual.main?.statements?.find(
      (node) => node.kind === 'Print'
    )?.value;
    const normalized = origin
      ? normalizeSourceIntegerZero(
          program,
          splitVersion(origin.from).id,
          splitVersion(profile).id
        )
      : program;
    const expected = expectedProgram(normalized, probe, value);
    const difference = meaningDifference(expected, actual);
    if (difference) {
      return { stage, reason: difference };
    }
    // meaningDifference deliberately ignores type annotations.
    stage = 'types';
    // A source-dependent +0 must wrap the operation and be typed itself.
    if (normalized.main.statements.at(-1).value.operator !== probe.operator) {
      assert.equal(value.type, 'integer');
      assert.equal(value.right.type, 'integer');
      value = value.left;
    }
    const operands = typedOperands(value);
    assert.deepEqual(
      operands.map((item) => item.type),
      expectedTypes(profile, probe, program, value, origin)
    );
    assert.equal(value.type, probe.type);
    return { source, meta: actual };
  } catch (error) {
    return { stage, reason: error.message };
  }
}

function available(probe, profile) {
  return (
    !probe.surface.length || probe.surface.includes(splitVersion(profile).id)
  );
}

export function inventoryRow(translator, profiles, probe, from, translate) {
  let origin;
  if (from) {
    if (!available(probe, from)) {
      return { ...probe, from, passed: [], failures: [], excluded: profiles };
    }
    const result = roundTrip(translator, from, probe);
    if (!result.meta) {
      return {
        ...probe,
        from,
        passed: [],
        failures: [{ profile: from, ...result }],
        blocked: profiles,
        excluded: [],
      };
    }
    origin = { from, translate, ...result };
  }
  const passed = [];
  const excluded = [];
  const failures = [];
  for (const profile of profiles) {
    if (!available(probe, profile)) {
      excluded.push(profile);
      continue;
    }
    const gap = roundTrip(translator, profile, probe, origin);
    if (!gap.meta) {
      failures.push({ profile, ...gap });
    } else {
      passed.push(profile);
    }
  }
  assert.ok(
    passed.length + failures.length,
    `No profiles for ${probe.operator}`
  );
  return { ...probe, from, passed, failures, excluded };
}

// Run the public text translator on every selected edge. Reuse a parse
// only for identical text under the same target grammar and edition. A
// changed output still gets parsed and all type checks run for every edge.
export function* operatorDirections(translator, profiles, probe, sources) {
  const reads = new Map();
  const reader = {
    fromMeta: translator.fromMeta,
    toMeta(source, profile) {
      const previous = reads.get(profile);
      if (previous?.source === source) {
        return previous.meta;
      }
      const meta = translator.toMeta(source, profile);
      reads.set(profile, { source, meta });
      return meta;
    },
  };
  for (const [from, translate] of sources) {
    yield inventoryRow(reader, profiles, probe, from, translate);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const translator = createTranslator();
  const profiles = operatorProfiles(translator);
  assert.equal(new Set(profiles).size, profiles.length);
  const args = process.argv.slice(2);
  const summary = args.includes('--summary');
  const directions = args.includes('--directions');
  const shard = process.env.UT_OPERATOR_SHARD;
  assert.ok(directions || !shard, 'Use --directions with UT_OPERATOR_SHARD');
  const origins = args.filter((arg) => arg.startsWith('--from='));
  assert.ok(origins.length <= 1, 'Expect at most one source profile');
  const from = origins[0]?.slice('--from='.length);
  if (origins.length) {
    assert.ok(profiles.includes(from), `Unknown source profile ${from}`);
  }
  const selected = args.filter(
    (arg) => !['--directions', '--summary', ...origins].includes(arg)
  );
  const probes = [...operatorProbes()];
  for (const name of selected) {
    assert.ok(
      probes.some((p) => p.operator === name),
      `Unknown operator ${name}`
    );
  }
  assert.ok(!from || !shard, 'Select a single source or a shard');
  const sources = directions
    ? selectShard(from ? [from] : profiles, 'operator', shard).map((id) => [
        id,
        createDirectionTranslator(id).translate,
      ])
    : [];
  let checked = 0;
  let failed = 0;
  for (const probe of probes) {
    if (selected.length && !selected.includes(probe.operator)) {
      continue;
    }
    const rows = directions
      ? operatorDirections(translator, profiles, probe, sources)
      : [inventoryRow(translator, profiles, probe, from)];
    for (const row of rows) {
      if (!summary) {
        console.log(JSON.stringify(row));
      } else if (row.failures.length) {
        const { profile, stage, reason } = row.failures[0];
        const signature = `${row.from ?? 'Meta'}: ${row.operator}(${row.operands.join(', ')})`;
        console.error(
          `${signature} has ${row.failures.length} gaps. First failure in ${profile} at ${stage}: ${String(reason).slice(0, 200)}`
        );
      }
      failed += row.failures.length;
      checked += row.passed.length + row.failures.length;
    }
  }
  assert.ok(checked, 'Empty operator inventory');
  console.error(
    `${failed} failed out of ${checked} operator round trips across ${profiles.length} registered profiles`
  );
  if (failed) {
    process.exitCode = 1;
  }
}

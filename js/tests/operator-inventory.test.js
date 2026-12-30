import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';
import { termsUnder } from '../src/meta/ontology.js';
import {
  inventoryRow,
  operatorDirections,
  operatorProbes,
  operatorProfiles,
  probeProgram,
} from '../../scripts/parity/operators.mjs';

import { selectShard } from '../../scripts/shard-selection.mjs';

const probes = [...operatorProbes()];
const divide = probes.find(({ operator }) => operator === 'divide');

it('expands all declared operators, preserving operand order and numeric domains', () => {
  assert.deepEqual(
    new Set(probes.map((p) => p.operator)),
    new Set([...termsUnder('unary-operator'), ...termsUnder('binary-operator')])
  );
  const tuples = (name) =>
    probes.filter((p) => p.operator === name).map((p) => p.operands);
  assert.deepEqual(tuples('divide'), [['integer', 'integer']]);
  assert.deepEqual(tuples('negate'), [['integer'], ['real']]);
  assert.deepEqual(tuples('add'), [
    ['integer', 'integer'],
    ['integer', 'real'],
    ['real', 'integer'],
    ['real', 'real'],
  ]);
  for (const probe of probes) {
    const { value } = probeProgram(probe).main.statements.at(-1);
    assert.equal(value.operator, probe.operator);
    assert.equal(value.type, probe.type);
    assert.deepEqual(
      [value.operand ?? value.left, value.right]
        .filter(Boolean)
        .map((item) => item.type),
      probe.operands
    );
  }
});

it('checks typed division from Python 2 across edition and grammar boundaries', () => {
  const translator = createTranslator();
  const profiles = operatorProfiles(translator);
  const destinations = ['javascript@es5', 'python@3', 'english'];
  for (const id of ['python@2', ...destinations]) {
    assert.ok(profiles.includes(id));
  }
  const row = inventoryRow(translator, destinations, divide, 'python@2');
  assert.deepEqual(row.failures, []);
  assert.deepEqual(row.passed, destinations);
});

it('requires a typed +0 after C-family integer division and remainder', () => {
  const translator = createTranslator();
  const targets = ['javascript', 'typescript', 'javascript@es5'];
  const remainder = probes.find(
    (p) => p.operator === 'remainder' && p.type === 'integer'
  );
  for (const probe of [divide, remainder]) {
    for (const from of ['c', 'cpp', 'objc']) {
      const row = inventoryRow(translator, targets, probe, from);
      assert.deepEqual(row.failures, []);
      assert.deepEqual(row.passed, targets);
    }
  }
  function corrupt(change) {
    const reader = {
      fromMeta: translator.fromMeta,
      toMeta(source, profile) {
        const tree = translator.toMeta(source, profile);
        if (profile === 'javascript') {
          const print = tree.main.statements.at(-1);
          print.value = change(print.value);
        }
        return tree;
      },
    };
    return inventoryRow(reader, ['javascript'], divide, 'c').failures.map(
      (f) => f.stage
    );
  }
  assert.deepEqual(
    corrupt((v) => v.left),
    ['meaning']
  );
  assert.deepEqual(
    corrupt((v) => ({ ...v, left: v.right, right: v.left })),
    ['meaning']
  );
  for (const path of [
    [],
    ['right'],
    ['left'],
    ['left', 'left'],
    ['left', 'right'],
  ]) {
    assert.deepEqual(
      corrupt((v) => {
        path.reduce((node, key) => node[key], v).type = 'real';
        return v;
      }),
      ['types']
    );
  }
});

it('reports write, read, meaning and type failures separately', () => {
  const translator = {
    fromMeta(program, id) {
      if (id === 'write') {
        throw new Error('unsupported');
      }
      return id;
    },
    toMeta(id) {
      if (id === 'read') {
        throw new Error('syntax');
      }
      const tree = probeProgram(divide);
      const { value } = tree.main.statements.at(-1);
      if (id === 'meaning') {
        value.operator = 'floorDivide';
      }
      if (id === 'types') {
        value.left.type = 'real';
      }
      return tree;
    },
  };
  const stages = ['write', 'read', 'meaning', 'types'];
  const row = inventoryRow(translator, stages, divide);
  assert.deepEqual(
    row.failures.map((f) => f.stage),
    stages
  );
  assert.deepEqual(row.passed, []);
  const blocked = inventoryRow(translator, stages, divide, 'types');
  assert.deepEqual(blocked.blocked, stages);
  assert.equal(blocked.failures.length, 1);
});

it('limits surface-specific shifts to their declared grammar', () => {
  const shift = probes.find((p) => p.operator === 'rightShift');
  const row = inventoryRow(createTranslator(), ['cpp', 'python'], shift);
  assert.deepEqual(row.excluded, ['python']);
  assert.deepEqual(row.passed, ['cpp']);
  assert.throws(
    () => inventoryRow(createTranslator(), [], divide),
    /No profiles/u
  );
});

it('reads explicit meta concatenation as ordered text parts across targets', () => {
  const probe = probes.find((p) => p.operator === 'concatenate');
  const profiles = ['javascript', 'lua', 'rust'];
  const translator = createTranslator();
  const row = inventoryRow(translator, profiles, probe, 'lua');
  assert.deepEqual(row.passed, profiles);
  const reversed = {
    fromMeta: translator.fromMeta,
    toMeta(source, profile) {
      const result = translator.toMeta(source, profile);
      result.main.statements.at(-1).value.parts.reverse();
      return result;
    },
  };
  assert.equal(
    inventoryRow(reversed, ['javascript'], probe).failures[0].stage,
    'meaning'
  );
});

it('infers a text binding from explicit meta concatenation', () => {
  const translator = createTranslator();
  const source =
    'const base = "alpha"; const joined = `${base}beta`; console.log(joined);';
  const input = translator.toMeta(source, 'javascript');
  const binding = input.main.statements[1];
  const [left, right] = binding.value.parts;
  delete binding.type;
  binding.value = { kind: 'Binary', operator: 'concatenate', left, right };
  for (const target of ['javascript', 'lua', 'rust']) {
    const written = translator.fromMeta(input, target);
    const actual = translator.toMeta(written, target);
    const joined = actual.main.statements[1];
    assert.equal(joined.type, 'text');
    assert.deepEqual(joined.value.parts, [left, right]);
  }
});

it('checks both direct and zero-tested text equality without masking changed comparisons', () => {
  const translator = createTranslator();
  for (const operator of ['equal', 'notEqual']) {
    const probe = probes.find(
      (p) => p.operator === operator && p.operands[0] === 'text'
    );
    const profiles = ['c', 'javascript', 'english'];
    assert.deepEqual(
      inventoryRow(translator, profiles, probe).passed,
      profiles
    );
    const altered = {
      fromMeta: (_tree, id) => id,
      toMeta(id) {
        const source = translator.fromMeta(probeProgram(probe), 'javascript');
        const tree = translator.toMeta(source, 'javascript');
        const { value } = tree.main.statements.at(-1);
        assert.equal(value.left.kind, 'TextCompare');
        if (id === 'reversed') {
          value.left.arguments.reverse();
        }
        if (id === 'nonzero') {
          value.right.value = 1;
        }
        if (id === 'inverted') {
          value.operator = operator === 'equal' ? 'notEqual' : 'equal';
        }
        if (id === 'mistyped') {
          value.left.arguments[0].type = 'integer';
        }
        if (id === 'real') {
          value.right.type = 'real';
        }
        return tree;
      },
    };
    const changed = inventoryRow(
      altered,
      ['reversed', 'nonzero', 'inverted', 'mistyped', 'real'],
      probe
    );
    assert.deepEqual(
      changed.failures.map((gap) => gap.stage),
      ['meaning', 'meaning', 'meaning', 'types', 'types']
    );
  }
});

it('checks exact promoted literals without accepting changed types or values', () => {
  const translator = createTranslator();
  const probe = probes.find(
    (p) => p.operator === 'less' && p.operands.join() === 'real,integer'
  );
  for (const from of [undefined, 'rust']) {
    const profiles = ['rust', 'wat', 'agda', 'javascript'];
    assert.deepEqual(
      inventoryRow(translator, profiles, probe, from).failures,
      []
    );
  }
  for (const [profile, field, type] of [
    ['rust', 'left', 'integer'],
    ['rust', 'right', 'text'],
    ['javascript', 'right', 'real'],
  ]) {
    const altered = {
      fromMeta: translator.fromMeta,
      toMeta(source, id) {
        const tree = translator.toMeta(source, id);
        tree.main.statements.at(-1).value[field].type = type;
        return tree;
      },
    };
    assert.equal(
      inventoryRow(altered, [profile], probe).failures[0].stage,
      'types'
    );
  }
  const altered = {
    fromMeta: translator.fromMeta,
    toMeta(source, id) {
      const tree = translator.toMeta(source, id);
      tree.main.statements.at(-1).value.right.value = 2.25;
      return tree;
    },
  };
  assert.equal(
    inventoryRow(altered, ['rust'], probe).failures[0].stage,
    'meaning'
  );
});

it('partitions every source and executes actual text translations across editions', () => {
  const t = createTranslator();
  const profiles = ['python@2', 'python@3', 'javascript@es5'];
  const edges = [];
  const run = (source, from, to) => {
    edges.push([from, to]);
    return t.translate(source, from, to);
  };
  for (const shard of ['1/2', '2/2']) {
    const inputs = selectShard(profiles, 'operator', shard).map((id) => [
      id,
      run,
    ]);
    for (const row of operatorDirections(t, profiles, divide, inputs)) {
      assert.deepEqual(row.passed, profiles);
    }
  }
  assert.deepEqual(
    edges.sort(),
    profiles.flatMap((a) => profiles.map((b) => [a, b])).sort()
  );
  for (const shard of ['0/2', '3/2', '1/4', '']) {
    assert.throws(
      () => selectShard(profiles, 'operator', shard),
      /Invalid operator shard/u
    );
  }
});

it('rejects changed output even after an identical target read succeeded', () => {
  const t = createTranslator();
  const bad = () =>
    t.fromMeta(probeProgram({ ...divide, operator: 'multiply' }), 'python@3');
  const rows = [
    ...operatorDirections(t, ['python@3'], divide, [
      ['python@2', t.translate],
      ['javascript', bad],
    ]),
  ];
  assert.deepEqual(rows[0].passed, ['python@3']);
  assert.equal(rows[1].failures[0].stage, 'meaning');
});

it('keeps integer shifts separate from C++ streams and groups the shift count', () => {
  const translator = createTranslator();
  const source = 'fn main() { println!("{}", 1 << 2 + 3 >> (4 << 1)); }';
  const expected =
    'fn main() {\n    println!("{}", 1 << (2 + 3) >> (4 << 1));\n}\n';
  for (const language of ['rust', 'rattle']) {
    const tree = translator.toMeta(source, language);
    const shift = tree.main.statements[0].value;
    assert.equal(shift.operator, 'bitShiftRight');
    assert.equal(shift.left.operator, 'bitShiftLeft');
    assert.equal(shift.left.right.operator, 'add');
    assert.equal(shift.right.operator, 'bitShiftLeft');
    assert.equal(translator.fromMeta(tree, language), expected);
    assert.throws(() => translator.fromMeta(tree, 'cpp'), /integer-shift/u);
  }
});

it('preserves Rust bitwise precedence between comparisons and shifts', () => {
  const t = createTranslator();
  const src = 'fn main() { println!("{}", 1 | 2 ^ 3 & 4 << 1 == 3); }';
  for (const id of ['rust', 'rattle']) {
    const tree = t.toMeta(src, id);
    const expr = tree.main.statements[0].value;
    assert.equal(expr.operator, 'equal');
    let part = expr.left;
    for (const op of ['bitOr', 'bitXor', 'bitAnd', 'bitShiftLeft']) {
      assert.equal(part.operator, op);
      part = part.right;
    }
    const out = t.fromMeta(tree, id);
    assert.equal(t.translate(out, id, id), out);
    const source = 'fn main() { println!("{}", 1 | 2); }';
    assert.throws(
      () => t.fromMeta(t.toMeta(source, id), 'python'),
      /integer-bitwise/u
    );
    // Direct Rust translation also has a separate Python module writer.
    const direct = () => t.translate(source, id, 'python');
    if (id === 'rust') {
      assert.match(direct(), /1 \| 2/u);
    } else {
      assert.throws(direct, /integer-bitwise/u);
    }
  }
});

it('reads binary operators across Rust and Rattle line breaks without joining statements', () => {
  const t = createTranslator();
  const code = `fn main() {
    let sum = 1
        + 2 *
          3;
    let good = sum == 7
        && sum
        > 0;
    println!("{}", good);
}`;
  for (const id of ['rust', 'rattle']) {
    const out = t.translate(code, id, id);
    assert.equal(out, t.translate(code.replaceAll(/\s*\n\s*/gu, ' '), id, id));
    assert.equal(t.translate(out, id, id), out);
  }
});

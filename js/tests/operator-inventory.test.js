import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';
import { termsUnder } from '../src/meta/ontology.js';
import {
  inventoryRow,
  operatorProbes,
  operatorProfiles,
  probeProgram,
} from '../../scripts/parity/operators.mjs';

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

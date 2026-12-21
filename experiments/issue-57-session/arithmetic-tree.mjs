// Every ordered pair of binary operators, both explicit groupings and
// implicit precedence. Compute each result with Python's AST and Fraction.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { arithmeticTree } from '../../examples/rosetta/priority/arithmetic-tree.mjs';
import { functionFixture } from '../../examples/rosetta/priority/functions.mjs';
import {
  javascriptEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';
import { priorityLanguages } from '../../scripts/rosetta-coverage.mjs';

const inputs = [...arithmeticTree.inputs];
for (const a of '+-*/') {
  for (const b of '+-*/') {
    inputs.push([`(9${a}6)${b}2`], [`9${a}(6${b}2)`], [`9 ${a} 6 ${b} 2`]);
  }
}
const oracle = `
import ast, json, operator, re, sys
from fractions import Fraction
operations = {ast.Add: operator.add, ast.Sub: operator.sub,
              ast.Mult: operator.mul, ast.Div: operator.truediv}

def value(node):
    if isinstance(node, ast.Constant):
        return Fraction(node.value)
    assert isinstance(node, ast.BinOp)
    return operations[type(node.op)](value(node.left), value(node.right))

for expr, in json.load(sys.stdin):
    canonical = re.sub("[0-9]+", lambda m: str(int(m[0])), expr)
    print(value(ast.parse(canonical, mode="eval").body))
`;
const expected = execFileSync('python3', ['-I', '-c', oracle], {
  input: JSON.stringify(inputs),
  encoding: 'utf8',
})
  .trim()
  .split('\n');
assert.deepEqual(
  expected.slice(0, arithmeticTree.inputs.length),
  arithmeticTree.expected
);
const test = functionFixture({ ...arithmeticTree, inputs, expected });
const errors = [];
verifyContract(
  test,
  { title: 'Arithmetic trees' },
  [javascriptEngine()],
  (message) => errors.push(message),
  priorityLanguages,
  { direct: true, formats: [] }
);
assert.deepEqual(errors, []);
console.log(
  `${inputs.length} expressions agree with exact fractions across all priority directions in JavaScript`
);

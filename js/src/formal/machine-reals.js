import runtime from '../../../data/runtime/native-real-printing.json' with { type: 'json' };
import { exact } from './machine-reader-shared.js';
import { allFunctions, hex } from './machine-shared.js';

export const realLiteral = (value) => {
  const [mantissa, exponent] = String(value).split('e');
  const decimal = mantissa.includes('.') ? mantissa : `${mantissa}.0`;
  return Object.is(value, -0)
    ? '-0.0'
    : exponent
      ? `${decimal}e${exponent}`
      : decimal;
};

export function realBits(value) {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  return `0x${hex(view.getBigUint64(0), 16)}`;
}

export function parseRealBits(bits) {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, BigInt(bits));
  return view.getFloat64(0);
}

export const floatingArithmetic = {
  add: 'add',
  sub: 'subtract',
  mul: 'multiply',
  div: 'divide',
  rem: 'remainder',
};

export function nativeRealSource(source, language) {
  return source.replace(runtime[language], '');
}

export const floatingOperator = {
  add: 'add',
  subtract: 'sub',
  multiply: 'mul',
  divide: 'div',
  remainder: 'rem',
};

const branch = {
  equal: ['e', 'ne', true],
  notEqual: ['ne', 'e', false],
  less: ['b', 'ae', true],
  lessOrEqual: ['be', 'a', true],
  greater: ['a', 'be'],
  greaterOrEqual: ['ae', 'b'],
};

export function x86RealJump(relation, label, when, gas = false) {
  const [yes, no, ordered] = branch[relation];
  const registers = gas ? ['%al', '%cl'] : ['al', 'cl'];
  const [result, parity] = registers;
  const lines = [`set${when ? yes : no} ${result}`];
  if (ordered !== undefined) {
    const reject = ordered === when;
    lines.push(
      `set${reject ? 'np' : 'p'} ${parity}`,
      `${reject ? 'and' : 'or'} ${gas ? [parity, result].join(', ') : registers.join(', ')}`
    );
  }
  return [...lines, `test ${result}, ${result}`, `jnz ${label}`];
}

export const armRealCondition = (relation, when) =>
  ({
    equal: ['eq', 'ne'],
    notEqual: ['ne', 'eq'],
    less: ['mi', 'pl'],
    lessOrEqual: ['ls', 'hi'],
    greater: ['gt', 'le'],
    greaterOrEqual: ['ge', 'lt'],
  })[relation][when ? 0 : 1];

export function nativeRealRuntime(program, language) {
  const needed = allFunctions(program).some((item) =>
    item.code.some(
      ([operation, argument]) =>
        operation === 'print-real' ||
        (operation === 'real-arithmetic' && argument === 'remainder')
    )
  );
  return needed ? ['', ...runtime[language].split('\n'), ''] : [];
}

export function realBranchRules(operandLines, branchLines, label) {
  return [true, false].flatMap((when) =>
    Object.keys(branch).map((relation) => [
      [...[...operandLines, ...branchLines(relation, when)].map(exact), label],
      (...matches) => [
        ['compare-real-jump', relation, matches.at(-1)[1], when],
      ],
    ])
  );
}

// Store types that the machine representation does not distinguish.
export function machineTypeComment(item, prefix, managed = false) {
  const hidden = managed
    ? ['text', 'array<text>']
    : ['real', 'array<real>', 'text', 'array<text>'];
  // An array parameter or result can be indistinguishable from an integer.
  const types = [item.returnType, ...item.slotTypes].map((type, index) =>
    hidden.includes(type) ||
    (index > 0 && type === 'boolean') ||
    (!managed && index <= item.parameterCount && type === 'array')
      ? type
      : '_'
  );
  return types.some((type) => type !== '_')
    ? [`${prefix} @types ${types.join(' ')}`]
    : [];
}

export function readMachineTypes(lines) {
  const index = lines.findIndex((line) =>
    /^(?:;;?|#|\/\/) @types(?: (?:real|text|boolean|array(?:<(?:real|text)>)?|_))+$/.test(
      line
    )
  );
  if (index < 0) {
    return { lines, types: {} };
  }
  const [returnType, ...slotTypes] = lines[index].split(' ').slice(2);
  return {
    lines: lines.filter((_, position) => position !== index),
    types: {
      returnType: returnType === '_' ? undefined : returnType,
      slotTypes: slotTypes.map((type) => (type === '_' ? undefined : type)),
    },
  };
}

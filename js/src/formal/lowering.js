// Lower a typed meta program to a small stack machine, then write that
// machine code as assembly (x86-64 NASM and GNU as, ARM64), CIL (ILAsm),
// JVM bytecode (Jasmin), LLVM IR or WebAssembly text.
//
// The stack machine has these instructions:
//
//   push n          load slot        store slot       pop
//   arithmetic op   (add subtract multiply divide remainder negate)
//   label L         jump L           compare-jump relation L
//   call name count return           return-nothing
//   print-integer   print-text value print-newline
//   comment text
//   new-array       (length, fill → array)       dup
//   element-index   (makes the integer on top an element index)
//   load-element    (array, index → value)       store-element (array,
//   array-length    (array → length)                 index, value → )
//
// Integers are 64-bit. Machine runtimes provide text handles and host I/O.
// Arrays live in local slots. An array literal is a new array of zeros
// whose elements are stored one by one.

import {
  expressionOrigins,
  withOrigin,
} from '../translation/source-origins.js';
import { number, walk } from '../meta/tree.js';
import { currentLoopContinue } from '../meta/loop-control.js';
import {
  machineIoName,
  machineIoParameters,
  machineValueName,
  machinePowerName,
} from './machine-io.js';
import { safeRange, slotMentions } from './machine-stepped-range.js';
import {
  machineTargetIds,
  supportsMachineArrayParameters,
} from './machine-targets.js';
import { powerCode } from './machine-power.js';
import { neutralName } from './names.js';

const relations = [
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
];

const opposite = {
  equal: 'notEqual',
  notEqual: 'equal',
  less: 'greaterOrEqual',
  lessOrEqual: 'greater',
  greater: 'lessOrEqual',
  greaterOrEqual: 'less',
};

const arithmetic = {
  add: 'add',
  subtract: 'subtract',
  multiply: 'multiply',
  divide: 'divide',
  integerDivide: 'divide',
  realDivide: 'divide',
  remainder: 'remainder',
};

const compoundOperators = {
  '+=': 'add',
  '-=': 'subtract',
  '*=': 'multiply',
  '/=': 'divide',
  '%=': 'remainder',
};

// How much each instruction changes the stack depth.
const stackEffect = {
  push: 1,
  'push-real': 1,
  load: 1,
  store: -1,
  pop: -1,
  arithmetic: -1,
  'real-arithmetic': -1,
  negate: 0,
  'compare-jump': -2,
  'compare-real-jump': -2,
  return: -1,
  'print-integer': -1,
  'print-text-value': -1,
  'text-value': 1,
  'print-real': -1,
  'new-array': -1,
  dup: 1,
  'load-element': -1,
  'store-element': -3,
};

function unsupported(what) {
  return new Error(`Machine targets cannot lower ${what}`);
}

const isMachineArrayType = (type) =>
  ['array', 'array<real>', 'array<text>'].includes(type);

class FunctionLowering {
  constructor(name, parameters, returns, functions, target, body) {
    this.name = name;
    this.returns = returns;
    this.functions = functions;
    this.hostIo = machineTargetIds.includes(target);
    this.target = target;
    this.collectionTypes = new Map();
    this.branchLiterals = new Map();
    this.body = body;
    this.slots = new Map(
      parameters.map(({ name: item }, index) => [item, index])
    );
    this.parameterCount = parameters.length;
    this.types = new Map(parameters.map(({ name, type }) => [name, type]));
    this.code = [];
    this.labels = 0;
    this.depth = 0;
    this.maxDepth = 0;
  }

  emit(operation, ...operands) {
    this.code.push(withOrigin([operation, ...operands], this.origin));
    const effect =
      operation === 'call'
        ? 1 - operands[1] - (this.functions.get(operands[0]).returns ? 0 : 1)
        : operation === 'host-io'
          ? 1 - machineIoParameters(operands[0])
          : (stackEffect[operation] ?? 0);
    this.depth += effect;
    this.maxDepth = Math.max(this.maxDepth, this.depth);
  }

  label() {
    this.labels += 1;
    return `L${this.labels}`;
  }

  slot(name) {
    if (!this.slots.has(name)) {
      this.slots.set(name, this.slots.size);
    }
    return this.slots.get(name);
  }

  known(name) {
    if (!this.slots.has(name)) {
      throw new Error(`"${name}" is used before it is declared`);
    }
    return this.slots.get(name);
  }

  block(node) {
    for (const statement of node.statements) {
      this.statement(statement);
    }
  }

  statement(node) {
    const lower = this[`lower${node.kind}`];
    if (!lower) {
      throw unsupported(`the ${node.kind} statement`);
    }
    const previous = this.origin;
    const origins = expressionOrigins(node);
    this.origin = origins.length
      ? {
          source: origins[0].source,
          lines: [...new Set(origins.flatMap(({ lines }) => lines))],
        }
      : previous;
    try {
      lower.call(this, node);
    } finally {
      this.origin = previous;
    }
  }

  lowerComment(node) {
    for (const line of node.text.split('\n')) {
      this.emit('comment', line);
    }
  }

  // Machine code has no layout to keep.
  lowerBlank() {}

  lowerDeclaration(node) {
    this.valueAs(node.value, node.type);
    this.types.set(node.name, node.type);
    this.emit('store', this.slot(node.name));
  }

  lowerIndexAssignment(node) {
    const real = this.types.get(node.name) === 'array<real>';
    this.emit('load', this.known(node.name));
    this.value(node.index);
    this.emit('element-index');
    this.valueAs(node.value, real ? 'real' : 'integer');
    this.emit('store-element', ...(real ? [true] : []));
  }

  arrayLiteral(node) {
    const real = node.type === 'array<real>';
    this.emit('push', node.elements.length);
    if (this.target === 'wat' && node.type === 'array<text>') {
      // A text element must start with an actual host handle, even when
      // the initializer stores overwrite every slot.
      this.emit('text-value', '');
    } else {
      this.emit(real ? 'push-real' : 'push', 0);
    }
    this.emit('new-array', ...(real ? [true] : []));
    node.elements.forEach((element, index) => {
      this.emit('dup');
      this.emit('push', index);
      this.emit('element-index');
      this.valueAs(element, real ? 'real' : 'integer');
      this.emit('store-element', ...(real ? [true] : []));
    });
  }

  lowerAssignment(node) {
    const slot = this.known(node.name);
    const type = this.types.get(node.name);
    if (node.operator === '=') {
      this.valueAs(node.value, type);
    } else if (compoundOperators[node.operator]) {
      this.emit('load', slot);
      this.valueAs(node.value, type);
      this.emit(
        type === 'real' ? 'real-arithmetic' : 'arithmetic',
        compoundOperators[node.operator]
      );
    } else {
      throw unsupported(`the ${node.operator} assignment`);
    }
    this.emit('store', slot);
  }

  lowerIf(node) {
    const otherwise = this.label();
    const done = this.label();
    this.whenFalse(node.condition, otherwise);
    this.block(node.then);
    this.emit('jump', done);
    this.emit('label', otherwise);
    if (node.otherwise) {
      this.statementOrBlock(node.otherwise);
    }
    this.emit('label', done);
  }

  statementOrBlock(node) {
    if (node.kind === 'Block') {
      this.block(node);
    } else {
      this.statement(node);
    }
  }

  lowerWhile(node) {
    const top = this.label();
    const done = this.label();
    this.emit('label', top);
    this.whenFalse(node.condition, done);
    this.loopBody(node.body, done, top);
    this.emit('jump', top);
    this.emit('label', done);
  }

  loopBody(body, exit, restart) {
    const previous = this.loopTargets;
    this.loopTargets = { exit, restart };
    try {
      this.block(body);
    } finally {
      this.loopTargets = previous;
    }
  }

  lowerLoopControl({ action }) {
    const target =
      action === 'break'
        ? this.loopTargets?.exit
        : action === 'continue' && this.loopTargets?.restart;
    if (!target) {
      throw unsupported(`the ${action} statement outside a supported loop`);
    }
    this.emit('jump', target);
  }

  lowerCountingLoop(node) {
    const slot = this.slot(node.variable);
    const stepped = Boolean(node.step);
    const cursor = stepped ? this.rangeCursor(node) : slot;
    const top = this.label();
    const done = this.label();
    const restart = currentLoopContinue(node.body) ? this.label() : undefined;
    if (restart && !stepped) {
      this.checkCountingRestart(node, slot);
    }
    this.value(node.start);
    this.emit('store', cursor);
    this.emit('label', top);
    this.emit('load', cursor);
    this.value(node.end);
    const relation = node.step?.value < 0 ? 'lessOrEqual' : 'greaterOrEqual';
    this.emit('compare-jump', relation, done);
    if (stepped) {
      this.emit('load', cursor);
      this.emit('store', slot);
    }
    this.loopBody(node.body, done, restart);
    if (restart) {
      this.emit('label', restart);
    }
    this.emit('load', cursor);
    this.emit('push', node.step?.value ?? 1);
    this.emit('arithmetic', 'add');
    this.emit('store', cursor);
    this.emit('jump', top);
    this.emit('label', done);
  }

  checkCountingRestart(node, slot) {
    let assignsTerm = false;
    walk(node.body, ({ kind, name }) => {
      assignsTerm ||=
        ['Assignment', 'Declaration'].includes(kind) && name === node.variable;
    });
    if (
      !safeRange(node.start, node.end, number(1)) ||
      !this.hasLocalRangeVariable(node, slot) ||
      assignsTerm
    ) {
      throw unsupported(
        'continue with nonliteral bounds or a shared or changed counting variable'
      );
    }
  }

  hasLocalRangeVariable(node, slot) {
    this.bindings ??= slotMentions(this.body);
    return (
      slot >= this.parameterCount &&
      this.bindings.get(node.variable) === slotMentions(node).get(node.variable)
    );
  }

  rangeCursor(node) {
    if (!safeRange(node.start, node.end, node.step)) {
      throw unsupported(
        'stepped ranges without literal safe integer controls and a nonzero stride'
      );
    }
    const slot = this.known(node.variable);
    if (!this.hasLocalRangeVariable(node, slot)) {
      throw unsupported(
        'stepped ranges with an iteration variable shared outside the loop'
      );
    }
    return this.privateSlot('machineRangeCursor', 'integer');
  }

  privateSlot(prefix, type) {
    this.bindings ??= slotMentions(this.body);
    this.usedBindings ??= new Set([
      ...[...this.bindings.keys()].map(neutralName),
      ...[...this.slots.keys()].map(neutralName),
    ]);
    let suffix = this.slots.size;
    let name = `${prefix}${suffix}`;
    while (this.usedBindings.has(neutralName(name))) {
      suffix += 1;
      name = `${prefix}${suffix}`;
    }
    this.usedBindings.add(neutralName(name));
    this.types.set(name, type);
    return this.slot(name);
  }

  lowerReturn(node) {
    if (node.value) {
      this.typedOperand(node.value, this.functions.get(this.name)?.returnType);
      this.emit('return');
    } else {
      this.emit('return-nothing');
    }
  }

  lowerPrint(node) {
    const parts =
      node.value.kind === 'Interpolation' ? node.value.parts : [node.value];
    for (const part of parts) {
      if (part.kind === 'Text') {
        if (this.hostIo && part.value.includes('\0')) {
          this.emit('text-value', part.value);
          this.emit('print-text-value');
        } else if (part.value) {
          this.emit('print-text', part.value);
        }
      } else if (['integer', 'real'].includes(part.type)) {
        this.value(part);
        this.emit(part.type === 'real' ? 'print-real' : 'print-integer');
      } else if (this.hostIo && ['text', 'boolean'].includes(part.type)) {
        this.value(part);
        if (part.type === 'boolean') {
          this.emit('host-io', 'show_boolean');
        }
        this.emit('print-text-value');
      } else {
        throw unsupported(`printing a ${part.type ?? 'untyped'} value`);
      }
    }
    if (node.newline) {
      this.emit('print-newline');
    }
  }

  lowerPrintError({ value, newline }) {
    if (
      !['wat', 'jvm', 'cil', 'llvm', 'nasm', 'gas', 'arm64'].includes(
        this.target
      ) ||
      value.kind !== 'Text'
    ) {
      throw unsupported('this write to standard error');
    }
    this.emit('print-error-text', value.value + (newline ? '\n' : ''));
  }

  lowerEvaluate(node) {
    this.typedOperand(node.expression);
    if (node.expression.kind !== 'Call' || this.returnsValue(node.expression)) {
      const { type, kind } = node.expression;
      if (
        type?.startsWith('array') ||
        [
          'ArrayLiteral',
          'NewArray',
          'ReadFileLines',
          'ListDirectory',
          'ProcessArguments',
        ].includes(kind)
      ) {
        this.emit('pop', true);
      } else {
        this.emit('pop');
      }
    }
  }

  returnsValue(call) {
    return this.functions.get(call.callee)?.returns;
  }

  valueAs(node, type) {
    if (type === 'real' && node.kind === 'Number') {
      this.emit('push-real', Number(node.value));
      return;
    }
    this.value(node);
    if (type === 'real' && node.type !== 'real') {
      this.emit('to-real');
    }
  }

  hostValue(node) {
    if (!this.hostIo) {
      throw unsupported(`a ${node.kind} value`);
    }
    if (node.kind === 'Text') {
      this.emit('text-value', node.value);
    } else if (node.kind === 'Interpolation') {
      const [first, ...rest] = node.parts;
      this.textPart(first ?? { kind: 'Text', value: '' });
      for (const part of rest) {
        this.textPart(part);
        this.emit('host-io', 'join_text');
      }
    } else if (node.kind === 'ProcessArguments') {
      this.emit('push', node.includeProgram ? 1 : 0);
      this.emit('host-io', 'process_arguments');
    } else {
      const operation =
        machineIoName(node.kind, this.target) ??
        machineValueName(node, this.target, this.collectionTypes);
      if (!operation) {
        throw unsupported(`a ${node.kind} value`);
      }
      if (
        node.kind === 'WriteFileBytes' &&
        !['array', 'array<integer>'].includes(node.arguments[1]?.type)
      ) {
        throw unsupported('writing a file from a non-integer byte array');
      }
      for (const argument of node.arguments) {
        this.value(argument);
      }
      this.emit('host-io', operation);
    }
  }

  textPart(part) {
    this.value(part);
    if (part.type === 'integer' || (!part.type && part.kind === 'Number')) {
      this.emit('host-io', 'show_integer');
    } else if (part.type !== 'text' && part.kind !== 'Text') {
      throw unsupported(
        `combining a ${part.type ?? 'untyped'} value with text`
      );
    }
  }

  // Push a value on the machine stack.
  value(node) {
    switch (node.kind) {
      case 'Number':
        this.emit(
          node.type === 'real' ? 'push-real' : 'push',
          Number(node.value)
        );
        return;
      case 'Boolean':
        this.emit('push', node.value ? 1 : 0);
        return;
      case 'Name':
        this.emit('load', this.known(node.name));
        return;
      case 'Call':
        this.call(node);
        return;
      case 'Unary':
        return this.unary(node);
      case 'Binary':
        return this.binary(node);
      case 'ArrayLiteral':
        return this.arrayLiteral(node);
      case 'NewArray':
        return this.newArray(node);
      case 'ToReal':
        this.valueAs(node.operand, 'real');
        return;
      case 'Index':
        this.value(node.array);
        this.value(node.index);
        this.emit('element-index');
        this.emit('load-element', ...(node.type === 'real' ? [true] : []));
        return;
      case 'Length':
        this.value(node.array);
        this.emit('array-length');
        return;
      default:
        return this.hostValue(node);
    }
  }

  newArray(node) {
    const real = node.type === 'array<real>';
    this.value(node.length);
    this.valueAs(node.fill, real ? 'real' : 'integer');
    this.emit('new-array', ...(real ? [true] : []));
  }

  call(node) {
    const callee = this.functions.get(node.callee);
    if (!callee) {
      throw unsupported(`a call to the unknown function "${node.callee}"`);
    }
    const argumentsToLower = node.arguments.slice();
    if (supportsMachineArrayParameters(this.target)) {
      callee.parameters.forEach(({ type }, index) => {
        const argument = argumentsToLower[index];
        if (!isMachineArrayType(type) || argument?.type === type) {
          return;
        }
        if (
          argument?.kind === 'ArrayLiteral' &&
          argument.elements.length === 0
        ) {
          argumentsToLower[index] = { ...argument, type };
          return;
        }
        throw unsupported(
          `argument ${index + 1} of "${node.callee}" as ${type}`
        );
      });
    }
    argumentsToLower.forEach((argument, index) => {
      const type = callee.parameters[index]?.type;
      if (type === 'boolean') {
        this.typedOperand(argument, type);
      } else {
        this.valueAs(argument, type);
      }
    });
    this.emit('call', node.callee, node.arguments.length);
  }

  unary(node) {
    if (node.operator === 'negate') {
      this.value(node.operand);
      this.emit(node.type === 'real' ? 'real-negate' : 'negate');
    } else if (node.operator === 'not') {
      this.booleanValue(node);
    } else {
      throw unsupported(`the unary operator "${node.operator}"`);
    }
  }

  power(node) {
    if (
      node.right.kind === 'Number' &&
      node.right.type === 'integer' &&
      Number.isSafeInteger(node.right.value) &&
      node.right.value >= 0
    ) {
      this.value(node.left);
      const slot = this.privateSlot('machinePower', node.left.type);
      for (const [op, operand] of powerCode(
        slot,
        this.privateSlot('machineFactor', node.left.type),
        node.right.value,
        node.left.type === 'real'
      )) {
        this.emit(op, operand);
      }
    } else if (
      this.hostIo &&
      node.type === 'real' &&
      ['integer', 'real'].includes(node.right.type)
    ) {
      this.value(node.left);
      this.value(node.right);
      if (node.right.type === 'integer') {
        this.emit('to-real');
      }
      this.emit('host-io', machinePowerName(node.left.type, this.target));
    } else {
      throw unsupported('the binary operator "power"');
    }
  }

  binary(node) {
    if (this.hostIo && node.operator === 'add' && node.type === 'text') {
      this.textPart(node.left);
      this.textPart(node.right);
      this.emit('host-io', 'join_text');
    } else if (
      node.operator === 'power' &&
      ['integer', 'real'].includes(node.left.type)
    ) {
      this.power(node);
    } else if (Object.hasOwn(arithmetic, node.operator)) {
      this.valueAs(node.left, node.type);
      this.valueAs(node.right, node.type);
      this.emit(
        node.type === 'real' ? 'real-arithmetic' : 'arithmetic',
        arithmetic[node.operator]
      );
    } else if (
      relations.includes(node.operator) ||
      ['and', 'or'].includes(node.operator)
    ) {
      this.booleanValue(node);
    } else {
      // Branching on an unknown operator would evaluate this same node again.
      throw unsupported(`the binary operator "${node.operator}"`);
    }
  }

  // A condition used as a value becomes 1 or 0.
  booleanValue(node) {
    const otherwise = this.label();
    const done = this.label();
    this.whenFalse(node, otherwise);
    this.emit('push', 1);
    this.emit('jump', done);
    this.emit('label', otherwise);
    this.depth -= 1;
    this.emit('push', 0);
    this.emit('label', done);
  }

  // Jump to the label when the condition is false; fall through otherwise.
  whenFalse(node, target) {
    this.branch(node, target, false);
  }

  checkTextComparison({ operator, left, right }) {
    if (left.type !== 'text' && right.type !== 'text') {
      return;
    }
    if (!['equal', 'notEqual'].includes(operator)) {
      throw unsupported('ordering text');
    }
    if (left.type !== right.type) {
      throw unsupported('comparing text with another type');
    }
  }

  // Comparisons, returns and discarded values have no typed destination.
  // A plain zero in a comparison is the implicit truth test for a flag.
  // Give explicit Boolean operands a typed, immutable local so flag == false
  // stays distinct from !flag even on machines with only integer comparisons.
  typedOperand(node, type) {
    if (node.kind !== 'Boolean') {
      this.valueAs(node, type);
      return;
    }
    if (!this.branchLiterals.has(node.value)) {
      this.branchLiterals.set(
        node.value,
        this.privateSlot('utid_bool', 'boolean')
      );
    }
    this.emit('load', this.branchLiterals.get(node.value));
  }

  branchComparison(node, target, jumpWhen) {
    this.checkTextComparison(node);
    const type = [node.left.type, node.right.type].includes('real')
      ? 'real'
      : 'integer';
    this.typedOperand(node.left, type);
    this.typedOperand(node.right, type);
    if (type === 'real') {
      this.emit('compare-real-jump', node.operator, target, jumpWhen);
    } else {
      this.emit(
        'compare-jump',
        jumpWhen ? node.operator : opposite[node.operator],
        target
      );
    }
  }

  branch(node, target, jumpWhen) {
    if (node.kind === 'Binary' && relations.includes(node.operator)) {
      this.branchComparison(node, target, jumpWhen);
    } else if (node.kind === 'Unary' && node.operator === 'not') {
      this.branch(node.operand, target, !jumpWhen);
    } else if (
      node.kind === 'Binary' &&
      ['and', 'or'].includes(node.operator)
    ) {
      // "a and b" is false when either part is false; "a or b" is true when
      // either part is true. Otherwise the second part decides.
      const shortCircuit = (node.operator === 'and') !== jumpWhen;
      if (shortCircuit) {
        this.branch(node.left, target, jumpWhen);
        this.branch(node.right, target, jumpWhen);
      } else {
        const skip = this.label();
        this.branch(node.left, skip, !jumpWhen);
        this.branch(node.right, target, jumpWhen);
        this.emit('label', skip);
      }
    } else {
      this.typedOperand(node, node.type);
      if (node.type === 'text' && this.hostIo) {
        this.emit('text-value', '');
      } else {
        this.emit('push', 0);
      }
      this.emit('compare-jump', jumpWhen ? 'notEqual' : 'equal', target);
    }
  }

  finish(comments = []) {
    const last = this.code.at(-1)?.[0];
    if (
      this.target === 'wat' &&
      this.name === 'main' &&
      last === 'return' &&
      !this.code.some(([op]) => op === 'return-nothing')
    ) {
      this.returns = true;
    }
    // Lifting removes the implicit epilogue. Emit it separately even when
    // the source ends with an explicit bare return, including in main.
    if (!this.returns) {
      this.emit('return-nothing');
    }
    const prologue = [];
    for (const [value, slot] of this.branchLiterals) {
      prologue.push(['push', value ? 1 : 0], ['store', slot]);
    }
    return {
      name: this.name,
      parameterCount: this.parameterCount,
      slotCount: this.slots.size,
      slotNames: [...this.slots.keys()],
      slotTypes: [...this.slots.keys()].map(
        (name) => this.types.get(name) ?? 'integer'
      ),
      returnType: this.functions.get(this.name)?.returnType,
      returns: this.returns,
      maxDepth: this.maxDepth,
      comments,
      code: prologue.concat(this.code),
    };
  }
}

// Lower a typed meta program (after the context rules) to stack machine code.
export function lowerProgram(program, { target } = {}) {
  const hostIo = machineTargetIds.includes(target);
  const functions = new Map(
    program.functions.map((item) => [
      item.name,
      {
        returns: item.returnType && item.returnType !== 'nothing',
        returnType: item.returnType,
        parameters: item.parameters,
      },
    ])
  );
  for (const item of program.functions) {
    if (
      item.returnType?.startsWith('array') &&
      !(
        supportsMachineArrayParameters(target) &&
        isMachineArrayType(item.returnType)
      )
    ) {
      throw unsupported(`the array returned by "${item.name}"`);
    }
    for (const parameter of item.parameters) {
      const supported = hostIo
        ? [
            'integer',
            'real',
            'boolean',
            'text',
            'tcp-stream',
            'tcp-listener',
            'thread-handle',
          ]
        : ['integer', 'real', 'boolean'];
      if (
        parameter.type &&
        !supported.includes(parameter.type) &&
        !(
          supportsMachineArrayParameters(target) &&
          isMachineArrayType(parameter.type)
        )
      ) {
        throw unsupported(
          `the ${parameter.type} parameter "${parameter.name}"`
        );
      }
    }
  }
  const lowered = program.functions.map((item) => {
    const lowering = new FunctionLowering(
      item.name,
      item.parameters,
      functions.get(item.name).returns,
      functions,
      target,
      item.body
    );
    lowering.block(item.body);
    return lowering.finish(item.comments);
  });
  const main = new FunctionLowering(
    'main',
    [],
    target === 'wat' && program.main.returnType === 'integer',
    functions,
    target,
    program.main
  );
  main.block(program.main);
  return {
    comments: program.comments ?? [],
    functions: lowered,
    main: main.finish(program.mainComments),
  };
}

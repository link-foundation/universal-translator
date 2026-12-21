// Lift stack machine code (see lowering.js) back into a meta program. This
// is the inverse of lowering: it rebuilds expressions with a symbolic stack
// and recognizes the jump patterns that lowering writes for conditions,
// "if", "while", counting loops and boolean values.
//
// Lowering patterns, with "→ X" meaning "compare-jump to X":
//
//   while    label T; condition → F; body; jump T; label F
//   if       condition → O; then; jump D; label O; otherwise; label D
//   boolean  condition → F; push 1; jump D; label F; push 0; label D
//
// A condition is a run of comparisons. Each comparison jumps to the false
// label F or to a "skip" label placed right after the run (for "or" inside
// "and", for example). The condition is rebuilt from the last comparison
// back to the first.

import { isLiteralEmptyArray, walk } from '../meta/tree.js';
import { readMachineSymbol } from './names.js';
import { raiseTruthFunctions } from '../meta/truth.js';
import {
  combineOrigins,
  expressionOrigins,
  inheritOrigin,
  sourceOrigin,
  withOrigin,
} from '../translation/source-origins.js';

import { liftMachineIo, machineIoParameters } from './machine-io.js';
import { readMachineRange, slotSpans } from './machine-stepped-range.js';
import { currentLoopContinue, stableLoopBound } from '../meta/loop-control.js';

const opposite = {
  equal: 'notEqual',
  notEqual: 'equal',
  less: 'greaterOrEqual',
  lessOrEqual: 'greater',
  greater: 'lessOrEqual',
  greaterOrEqual: 'less',
};

// Instructions that leave a value on the stack.
const valueOperations = new Set([
  'push',
  'push-real',
  'to-real',
  'real-arithmetic',
  'real-negate',
  'load-real-element',
  'load',
  'arithmetic',
  'negate',
  'element-index',
  'load-element',
  'array-length',
  'text-value',
  'host-io',
]);

const ALWAYS = { kind: 'Always' };
const realRelations = new WeakSet();

function liftError(message) {
  return new Error(`Cannot lift machine code: ${message}`);
}

// A literal stored in a declared boolean slot has the same machine
// representation as an integer. Preserve all unmarked numeric stores.
function slotValue(value, type) {
  if (type !== 'boolean' || value.kind !== 'Number') {
    return value;
  }
  if (value.type === 'real' || ![0, 1].includes(value.value)) {
    throw liftError('expected zero or one in a boolean slot');
  }
  return inheritOrigin({ kind: 'Boolean', value: value.value === 1 }, value);
}

const binary = (operator, left, right) => ({
  kind: 'Binary',
  operator,
  left,
  right,
});

function negateNumber(value, real) {
  if (real) {
    return { kind: 'Number', value: -value, type: 'real' };
  }
  return { kind: 'Number', value: value === 0 ? 0 : -value };
}

function negate(condition) {
  if (
    condition.kind === 'Binary' &&
    opposite[condition.operator] &&
    (['equal', 'notEqual'].includes(condition.operator) ||
      !realRelations.has(condition))
  ) {
    return inheritOrigin(
      { ...condition, operator: opposite[condition.operator] },
      condition
    );
  }
  if (
    condition.kind === 'Binary' &&
    ['and', 'or'].includes(condition.operator)
  ) {
    return inheritOrigin(
      binary(
        condition.operator === 'and' ? 'or' : 'and',
        negate(condition.left),
        negate(condition.right)
      ),
      condition
    );
  }
  if (condition.kind === 'Unary' && condition.operator === 'not') {
    return withOrigin(
      condition.operand,
      combineOrigins([sourceOrigin(condition.operand), sourceOrigin(condition)])
    );
  }
  return { kind: 'Unary', operator: 'not', operand: condition };
}

const both = (left, right) =>
  right === ALWAYS ? left : binary('and', left, right);
const either = (left, right) =>
  right === ALWAYS ? ALWAYS : binary('or', left, right);

// The condition under which execution continues after the comparison "if
// test, jump to target" and later passes the end of the whole condition.
//   whenTarget: the condition at the target (false for the false label)
//   next:       the condition after the comparison
function fallThrough(test, whenTarget, next) {
  if (whenTarget === false) {
    return both(negate(test), next);
  }
  if (whenTarget === next) {
    return next;
  }
  if (whenTarget === ALWAYS) {
    return either(test, next);
  }
  // next = Y or P(target): reaching the target means P(target) decides.
  if (
    next.kind === 'Binary' &&
    next.operator === 'or' &&
    next.right === whenTarget
  ) {
    return either(both(negate(test), next.left), whenTarget);
  }
  if (
    next.kind === 'Binary' &&
    next.operator === 'and' &&
    next.right === whenTarget
  ) {
    return both(either(test, next.left), whenTarget);
  }
  return either(both(test, whenTarget), both(negate(test), next));
}

// The statements of one block while they are lifted: the symbolic stack,
// the names declared so far and the parts of a print without its newline.
class BlockLifting {
  constructor(lifting, outer) {
    this.lifting = lifting;
    this.scope = new Set(outer);
    this.statements = [];
    this.stack = [];
    this.prints = [];
    this.printOrigins = [];
    // Array literals whose elements are still being stored, with their
    // lengths.
    this.building = new Map();
  }

  pop() {
    if (!this.stack.length) {
      throw liftError('a statement needs a value on the stack');
    }
    return this.stack.pop();
  }

  flush(newline) {
    const { prints } = this;
    if (!prints.length && !newline) {
      return;
    }
    let value = { kind: 'Text', value: '' };
    if (prints.length === 1) {
      [value] = prints;
    } else if (prints.length) {
      value = { kind: 'Interpolation', parts: prints };
    }
    this.statements.push(
      withOrigin(
        { kind: 'Print', value, newline },
        combineOrigins(this.printOrigins)
      )
    );
    this.prints = [];
    this.printOrigins = [];
  }

  add(statement) {
    this.flush(false);
    this.statements.push(
      sourceOrigin(statement) ? statement : withOrigin(statement, this.origin)
    );
  }

  store(name, value) {
    if (this.scope.has(name)) {
      this.saveStackBeforeStore(name);
    }
    if (this.lifting.isBoolean(value)) {
      this.lifting.booleans.add(name);
    }
    if (this.scope.has(name)) {
      this.add({ kind: 'Assignment', name, operator: '=', value });
    } else {
      this.scope.add(name);
      this.add({ kind: 'Declaration', name, value });
    }
  }

  // Machine operands already on the stack must observe the old slot value.
  // Save the affected prefix in stack order before assigning to that slot.
  saveStackBeforeStore(name) {
    const last = this.stack.findLastIndex((value) => {
      let readsSlot = false;
      walk(value, (node) => {
        readsSlot ||= node.kind === 'Name' && node.name === name;
      });
      return readsSlot;
    });
    for (let index = 0; index <= last; index += 1) {
      const value = this.stack[index];
      if (
        value.kind === 'Building' ||
        (value.kind === 'ArrayLiteral' &&
          this.building.get(value) > value.elements.length)
      ) {
        throw liftError('a store interrupts an unfinished array literal');
      }
      const saved = this.lifting.savedStackName();
      if (this.lifting.isBoolean(value)) {
        this.lifting.booleans.add(saved);
      }
      this.scope.add(saved);
      this.add(
        withOrigin(
          { kind: 'Declaration', name: saved, value },
          combineOrigins(expressionOrigins(value))
        )
      );
      this.stack[index] = inheritOrigin(
        { kind: 'Name', name: saved, ...(value.type && { type: value.type }) },
        value
      );
    }
  }

  // An array literal is lowered as a new array of zeros whose elements are
  // stored one by one, each after a dup of the array.
  duplicate() {
    const top = this.stack.at(-1);
    const built = this.building.get(top);
    if (built && top.elements.length < built) {
      withOrigin(top, combineOrigins([sourceOrigin(top), this.origin]));
      this.stack.push({ kind: 'Building', literal: top });
      return;
    }
    if (
      top?.kind !== 'NewArray' ||
      top.length.kind !== 'Number' ||
      top.fill.kind !== 'Number' ||
      top.fill.value !== 0
    ) {
      throw liftError('a dup that does not build an array literal');
    }
    const literal = withOrigin(
      {
        kind: 'ArrayLiteral',
        elements: [],
        ...(top.type ? { type: top.type } : {}),
      },
      combineOrigins([...expressionOrigins(top), this.origin])
    );
    this.building.set(literal, top.length.value);
    this.stack[this.stack.length - 1] = literal;
    this.stack.push({ kind: 'Building', literal });
  }

  storeElement() {
    const value = this.pop();
    const index = this.pop();
    const array = this.pop();
    if (array.kind === 'Building') {
      const { elements } = array.literal;
      if (index.kind !== 'Number' || index.value !== elements.length) {
        throw liftError('array literal elements out of order');
      }
      elements.push(value);
      withOrigin(
        array.literal,
        combineOrigins([
          sourceOrigin(array.literal),
          sourceOrigin(index),
          this.origin,
        ])
      );
      return;
    }
    if (array.kind !== 'Name') {
      throw liftError('an element stored into an unnamed array');
    }
    this.add({ kind: 'IndexAssignment', name: array.name, index, value });
  }

  printText(value) {
    const last = this.prints.at(-1);
    if (last?.kind === 'Text') {
      this.prints[this.prints.length - 1] = withOrigin(
        {
          kind: 'Text',
          value: last.value + value,
        },
        combineOrigins([sourceOrigin(last), this.origin])
      );
    } else {
      this.prints.push(withOrigin({ kind: 'Text', value }, this.origin));
    }
  }

  instruction(operation, operands, origin, loop) {
    this.origin = origin;
    if (operation.startsWith('print-') && operation !== 'print-error-text') {
      this.printOrigins.push(origin);
    }
    const { lifting } = this;
    const statements = {
      comment: () => this.add({ kind: 'Comment', text: operands[0] }),
      store: () => {
        const [slot] = operands;
        const value = this.pop();
        lifting.slotTypes[slot] ??= value.type;
        this.store(
          lifting.names[slot],
          slotValue(value, lifting.slotTypes[slot])
        );
      },
      pop: () => this.add({ kind: 'Evaluate', expression: this.pop() }),
      return: () => this.add({ kind: 'Return', value: this.pop() }),
      'return-nothing': () => this.add({ kind: 'Return' }),
      trap: () =>
        this.add({
          kind: 'Throw',
          mode: 'value',
          value: { kind: 'Text', value: 'Machine trap' },
        }),
      'print-integer': () => this.prints.push(this.pop()),
      'print-text-value': () => this.prints.push(this.pop()),
      'print-real': () => this.prints.push({ ...this.pop(), type: 'real' }),
      'print-text': () => this.printText(operands[0]),
      'print-newline': () => this.flush(true),
      'print-error-text': () => {
        const [text] = operands;
        const newline = text.endsWith('\n');
        this.add({
          kind: 'PrintError',
          value: { kind: 'Text', value: newline ? text.slice(0, -1) : text },
          newline,
        });
      },
      dup: () => this.duplicate(),
      'store-element': () => this.storeElement(),
      'store-real-element': () => this.storeElement(),
      jump: () => this.loopJump(operands[0], loop),
    };
    if (statements[operation]) {
      statements[operation]();
      return;
    }
    lifting.expression(this.stack, operation, operands, origin);
    // A call to a procedure that returns nothing is a statement.
    if (operation === 'call' && !lifting.functions.get(operands[0])) {
      this.add({ kind: 'Evaluate', expression: this.stack.pop() });
    }
  }

  loopJump(label, loop) {
    const action = loop?.get(label);
    if (!action || this.stack.length) {
      throw liftError(`an unexpected jump to "${label}"`);
    }
    this.add({ kind: 'LoopControl', action });
  }

  finish() {
    this.flush(false);
    if (this.stack.length) {
      throw liftError('values are left on the stack');
    }
    return { kind: 'Block', statements: countingLoops(this.statements) };
  }
}

class FunctionLifting {
  constructor(item, functions, booleanFunctions = new Set()) {
    this.item = item;
    this.functions = functions;
    this.booleanFunctions = booleanFunctions;
    this.code = item.code;
    this.slotSpans = slotSpans(this.code);
    this.names = item.slotNames.map(readMachineSymbol);
    this.labels = new Map();
    this.code.forEach(([operation, label], index) => {
      if (operation === 'label') {
        this.labels.set(label, index);
      }
    });
    this.booleans = new Set();
    this.slotTypes = [...(item.slotTypes ?? [])];
    this.savedStackCount = 0;
  }

  savedStackName() {
    for (;;) {
      this.savedStackCount += 1;
      // The digits stay with the word when a camelCase reader sees the name.
      const name = `machine-saved-value${this.savedStackCount}`;
      const alternate = `machine-saved-value-${this.savedStackCount}`;
      const taken = (identifier) =>
        identifier === name || identifier === alternate;
      if (
        !this.names.some(taken) &&
        !Array.from(this.functions.keys()).some((callee) =>
          taken(readMachineSymbol(callee))
        )
      ) {
        return name;
      }
    }
  }

  at(index) {
    return this.code[index] ?? [];
  }

  labelIndex(label) {
    if (!this.labels.has(label)) {
      throw liftError(`the label "${label}" is missing`);
    }
    return this.labels.get(label);
  }

  // Read a stack expression that ends with a comparison jump, starting at
  // index. Returns { test, target, next } or null.
  comparison(index, stack = []) {
    const values = [...stack];
    let position = index;
    for (;;) {
      const [operation, ...operands] = this.at(position);
      if (
        ['compare-jump', 'compare-real-jump'].includes(operation) &&
        values.length === 2
      ) {
        const [left, right] = values;
        const test = this.branchTest(operation, operands, left, right);
        return {
          test: withOrigin(
            test,
            combineOrigins([
              sourceOrigin(test),
              sourceOrigin(this.at(position)),
            ])
          ),
          target: operands[1],
          next: position + 1,
        };
      }
      if (valueOperations.has(operation)) {
        this.expression(
          values,
          operation,
          operands,
          sourceOrigin(this.at(position))
        );
      } else if (operation === 'call' && this.functions.get(operands[0])) {
        this.expression(
          values,
          operation,
          operands,
          sourceOrigin(this.at(position))
        );
      } else {
        return null;
      }
      position += 1;
    }
  }

  branchTest(operation, [operator, , when], left, right) {
    if (operation === 'compare-jump') {
      return this.relation(operator, left, right);
    }
    const test = binary(operator, left, right);
    realRelations.add(test);
    return when ? test : negate(test);
  }

  // "flag != 0" is how lowering tests a boolean value.
  relation(operator, left, right) {
    if (
      right.kind === 'Number' &&
      right.value === 0 &&
      this.isBoolean(left) &&
      ['equal', 'notEqual'].includes(operator)
    ) {
      return withOrigin(
        operator === 'notEqual' ? left : negate(left),
        combineOrigins([
          ...expressionOrigins(left),
          ...expressionOrigins(right),
        ])
      );
    }
    return binary(operator, left, right);
  }

  isBoolean(expression) {
    if (expression.kind === 'Name') {
      return this.booleans.has(expression.name);
    }
    return isTruthValue(expression, this.booleanFunctions);
  }

  // Read the whole condition that starts with the comparison at index (or
  // with the comparison already read as first). Returns { condition, falseLabel, end }.
  condition(index, first) {
    const steps = [];
    const open = new Map();
    let best = null;
    let position = index;
    let comparison = first ?? this.comparison(position);
    if (!comparison) {
      throw liftError(`no condition at instruction ${index}`);
    }
    for (;;) {
      if (comparison) {
        steps.push({ ...comparison });
        open.set(comparison.target, (open.get(comparison.target) ?? 0) + 1);
        position = comparison.next;
      } else {
        const [, label] = this.at(position);
        steps.push({ label });
        open.delete(label);
        position += 1;
      }
      if (open.size === 1) {
        best = {
          steps: steps.length,
          end: position,
          falseLabel: [...open.keys()][0],
        };
      }
      const [operation, label] = this.at(position);
      if (operation === 'label' && open.has(label)) {
        comparison = null;
        continue;
      }
      comparison = this.comparison(position);
      if (!comparison) {
        break;
      }
    }
    if (!best) {
      throw liftError(
        `the condition at instruction ${index} has no single false label`
      );
    }
    return {
      ...best,
      condition: this.rebuild(steps.slice(0, best.steps), best.falseLabel),
    };
  }

  rebuild(steps, falseLabel) {
    const atLabel = new Map([[falseLabel, false]]);
    let next = ALWAYS;
    for (let index = steps.length - 1; index >= 0; index -= 1) {
      const step = steps[index];
      if (step.label) {
        atLabel.set(step.label, next);
        continue;
      }
      if (!atLabel.has(step.target)) {
        throw liftError(`the jump to "${step.target}" leaves the condition`);
      }
      next = fallThrough(step.test, atLabel.get(step.target), next);
    }
    if (next === ALWAYS) {
      throw liftError('a condition that is always true');
    }
    return next;
  }

  expression(stack, operation, operands, origin) {
    this.expressionValue(stack, operation, operands);
    const top = stack.at(-1);
    if (top) {
      withOrigin(top, combineOrigins([sourceOrigin(top), origin]));
    }
  }

  hostIo(stack, name) {
    const count = machineIoParameters(name);
    if (stack.length < count) {
      throw liftError(`"${name}" needs ${count} values on the stack`);
    }
    return liftMachineIo(name, stack.splice(stack.length - count, count));
  }

  expressionValue(stack, operation, operands) {
    const pop = () => {
      if (!stack.length) {
        throw liftError(`"${operation}" needs a value on the stack`);
      }
      return stack.pop();
    };
    switch (operation) {
      case 'push':
        stack.push({ kind: 'Number', value: operands[0] });
        return;
      case 'text-value':
        stack.push({ kind: 'Text', value: operands[0] });
        return;
      case 'host-io':
        stack.push(this.hostIo(stack, operands[0]));
        return;
      case 'push-real':
        stack.push({ kind: 'Number', value: operands[0], type: 'real' });
        return;
      case 'to-real': {
        const operand = pop();
        stack.push({ ...operand, type: 'real' });
        return;
      }
      case 'load': {
        const [slot] = operands;
        const type = this.slotTypes[slot];
        stack.push({
          kind: 'Name',
          name: this.names[slot],
          ...(type ? { type } : {}),
        });
        return;
      }
      case 'array-length':
        stack.push({ kind: 'Length', array: pop() });
        return;
      case 'call': {
        const [callee, count] = operands;
        const callArguments = stack.splice(stack.length - count, count);
        if (callArguments.length !== count) {
          throw liftError(`the call to "${callee}" needs ${count} values`);
        }
        stack.push({
          kind: 'Call',
          callee: readMachineSymbol(callee),
          arguments: callArguments,
        });
        return;
      }
      default:
        return this.operatorValue(stack, operation, operands, pop);
    }
  }

  operatorValue(stack, operation, operands, pop) {
    switch (operation) {
      case 'arithmetic':
      case 'real-arithmetic': {
        const right = pop();
        const left = pop();
        const real =
          operation === 'real-arithmetic' ||
          left.type === 'real' ||
          right.type === 'real';
        const operator =
          real && operands[0] === 'divide' ? 'realDivide' : operands[0];
        stack.push({
          ...binary(operator, left, right),
          ...(real ? { type: 'real' } : {}),
        });
        return;
      }
      case 'negate':
      case 'real-negate': {
        const operand = pop();
        const real = operation === 'real-negate' || operand.type === 'real';
        if (operand.kind === 'Number') {
          stack.push(negateNumber(operand.value, real));
          return;
        }
        stack.push({
          kind: 'Unary',
          operator: 'negate',
          operand,
          ...(real ? { type: 'real' } : {}),
        });
        return;
      }
      default:
        return this.arrayValue(stack, operation, pop);
    }
  }

  arrayValue(stack, operation, pop) {
    switch (operation) {
      case 'element-index':
        return;
      case 'new-array':
      case 'new-real-array': {
        const fill = pop();
        const length = pop();
        const array = isLiteralEmptyArray(length, fill)
          ? { kind: 'ArrayLiteral', elements: [] }
          : { kind: 'NewArray', length, fill };
        stack.push(
          operation === 'new-real-array' || fill.type === 'real'
            ? { ...array, type: 'array<real>' }
            : array
        );
        return;
      }
      case 'load-element':
      case 'load-real-element': {
        const index = pop();
        const array = pop();
        const real =
          operation === 'load-real-element' || array.type === 'array<real>';
        stack.push({
          kind: 'Index',
          array,
          index,
          ...(real ? { type: 'real' } : {}),
        });
        return;
      }
      default:
        throw liftError(`"${operation}" is not an expression`);
    }
  }

  // Lift the instructions in [start, end) into a block.
  block(start, end, outer, loop) {
    const lifted = new BlockLifting(this, outer);
    let index = start;
    while (index < end) {
      const current = index;
      lifted.origin = sourceOrigin(this.at(index));
      const [operation, ...operands] = this.at(index);
      if (operation === 'label') {
        index = this.loop(index, lifted);
      } else if (['compare-jump', 'compare-real-jump'].includes(operation)) {
        const right = lifted.pop();
        const left = lifted.pop();
        const test = this.branchTest(operation, operands, left, right);
        const found = this.condition(index, {
          test: withOrigin(
            test,
            combineOrigins([sourceOrigin(test), lifted.origin])
          ),
          target: operands[1],
          next: index + 1,
        });
        if (this.isBooleanValue(found)) {
          index = found.end + 5;
          lifted.stack.push(
            withOrigin(
              found.condition,
              combineOrigins([
                sourceOrigin(found.condition),
                ...this.code.slice(found.end, index).map(sourceOrigin),
              ])
            )
          );
        } else {
          index = this.branch(found, lifted, end, loop);
        }
      } else {
        lifted.instruction(operation, operands, lifted.origin, loop);
        index += 1;
      }
      if (index <= current) {
        throw liftError(
          `expected forward progress after instruction ${current}`
        );
      }
    }
    return lifted.finish();
  }

  isBooleanValue({ end, falseLabel }) {
    const [one, jump, label, zero, done] = [0, 1, 2, 3, 4].map((offset) =>
      this.at(end + offset)
    );
    return (
      one[0] === 'push' &&
      one[1] === 1 &&
      jump[0] === 'jump' &&
      label[0] === 'label' &&
      label[1] === falseLabel &&
      zero[0] === 'push' &&
      zero[1] === 0 &&
      done[0] === 'label' &&
      done[1] === jump[1]
    );
  }

  // A single arm can end in a return, break or complete statement.
  // A nested arm may end at its own join. The enclosing arm can join
  // at the exact range update label even though it ends the body.
  singleArm({ end, falseLabel }, otherwise, limit, loop) {
    const [jump, done] = this.at(otherwise - 1);
    return (
      otherwise > end &&
      (otherwise < limit ||
        (otherwise === limit && loop?.get(falseLabel) === 'continue')) &&
      (['return', 'return-nothing', 'store', 'print-newline', 'label'].includes(
        jump
      ) ||
        (jump === 'jump' && loop?.get(done) === 'break'))
    );
  }

  // condition → O; then; jump D; label O; otherwise; label D
  branch(found, lifted, limit, loop) {
    const { condition, end, falseLabel } = found;
    const otherwise = this.labelIndex(falseLabel);
    const [jump, done] = this.at(otherwise - 1);
    const singleArm = this.singleArm(found, otherwise, limit, loop);
    if (jump !== 'jump' && !singleArm) {
      throw liftError(`the "if" before "${falseLabel}" has no jump to its end`);
    }
    const doneIndex = singleArm ? otherwise : this.labelIndex(done);
    const then = this.block(
      end,
      singleArm ? otherwise : otherwise - 1,
      lifted.scope,
      loop
    );
    const statement = withOrigin(
      { kind: 'If', condition, then },
      combineOrigins([
        lifted.origin,
        ...[otherwise - 1, otherwise, doneIndex].map((index) =>
          sourceOrigin(this.at(index))
        ),
      ])
    );
    if (!singleArm) {
      const rest = this.block(otherwise + 1, doneIndex, lifted.scope, loop);
      if (rest.statements.length === 1 && rest.statements[0].kind === 'If') {
        statement.otherwise = rest.statements[0];
      } else if (rest.statements.length) {
        statement.otherwise = rest;
      }
    }
    lifted.add(statement);
    return doneIndex + 1;
  }

  // label T; condition → F; body; jump T; label F
  loop(index, lifted) {
    const [, top] = this.at(index);
    const found = this.condition(index + 1);
    const exit = this.labelIndex(found.falseLabel);
    const [jump, target] = this.at(exit - 1);
    if (jump !== 'jump' || target !== top) {
      throw liftError(`the label "${top}" does not start a loop`);
    }
    const range = readMachineRange(
      this.item,
      this.slotSpans,
      index,
      found.end,
      exit
    );
    const initialization = lifted.statements.at(-1);
    if (
      range &&
      initialization?.kind === 'Declaration' &&
      initialization.name === this.names[range.cursor] &&
      (range.cursor === range.variable ||
        !lifted.scope.has(this.names[range.variable]))
    ) {
      const variable = this.names[range.variable];
      lifted.statements.pop();
      lifted.scope.delete(initialization.name);
      const scope = new Set([...lifted.scope, variable]);
      const targets = new Map([[found.falseLabel, 'break']]);
      if (range.restart) {
        targets.set(range.restart, 'continue');
      }
      const body = this.block(range.bodyStart, range.bodyEnd, scope, targets);
      lifted.add(
        withOrigin(
          {
            kind: 'CountingLoop',
            variable,
            start: range.start,
            end: range.end,
            ...(range.step ? { step: range.step } : {}),
            body,
          },
          combineOrigins([
            ...expressionOrigins(initialization),
            ...this.code.slice(index, range.bodyStart).map(sourceOrigin),
            ...this.code.slice(range.bodyEnd, exit + 1).map(sourceOrigin),
          ])
        )
      );
      return exit + 1;
    }
    lifted.add(
      withOrigin(
        {
          kind: 'While',
          condition: found.condition,
          body: this.block(
            found.end,
            exit - 1,
            lifted.scope,
            new Map([
              [top, 'continue'],
              [found.falseLabel, 'break'],
            ])
          ),
        },
        combineOrigins([
          lifted.origin,
          sourceOrigin(this.at(exit - 1)),
          sourceOrigin(this.at(exit)),
        ])
      )
    );
    return exit + 1;
  }

  lift() {
    const parameters = this.names.slice(0, this.item.parameterCount);
    const body = this.block(0, this.code.length, parameters);
    const last = body.statements.at(-1);
    if (last?.kind === 'Return' && !last.value) {
      body.statements.pop();
    }
    return {
      parameters: parameters.map((name, slot) => ({
        name,
        type: this.slotTypes[slot] ?? 'integer',
      })),
      body,
    };
  }
}

const isName = (expression, name) =>
  expression?.kind === 'Name' && expression.name === name;

const mentions = (tree, name) =>
  JSON.stringify(tree).includes(`"name":${JSON.stringify(name)}`);

// "i = start; while (i < end) { ...; i = i + 1 }" is a counting loop when
// the loop body does not change i otherwise and i is not used afterwards.
const isStep = (step, variable) =>
  step?.kind === 'Assignment' &&
  step.name === variable &&
  step.value.kind === 'Binary' &&
  step.value.operator === 'add' &&
  isName(step.value.left, variable) &&
  step.value.right.kind === 'Number' &&
  step.value.right.type !== 'real' &&
  step.value.right.value === 1;

const isBound = (loop, variable) =>
  loop?.kind === 'While' &&
  loop.condition.kind === 'Binary' &&
  loop.condition.operator === 'less' &&
  isName(loop.condition.left, variable);

function isCountingLoop(start, loop) {
  const variable = start.name;
  if (
    !isBound(loop, variable) ||
    start.type === 'real' ||
    start.value?.type === 'real' ||
    loop.condition.right.type === 'real' ||
    !isStep(loop.body.statements.at(-1), variable)
  ) {
    return false;
  }
  return (
    stableLoopBound(
      variable,
      loop.condition.right,
      loop.body.statements.slice(0, -1)
    ) && !currentLoopContinue(loop.body.statements)
  );
}

// Machine targets may reuse one slot for several non-overlapping counters.
// Raise the whole group only if every later use starts an independent loop.
function counterGroup(statements, first) {
  const start = statements[first];
  if (
    start.kind !== 'Declaration' ||
    !isCountingLoop(start, statements[first + 1])
  ) {
    return [];
  }
  const group = [first];
  for (let index = first + 2; index < statements.length; index += 1) {
    const next = statements[index];
    if (!mentions(next, start.name)) {
      continue;
    }
    if (
      next.kind !== 'Assignment' ||
      next.name !== start.name ||
      next.operator !== '=' ||
      mentions(next.value, start.name) ||
      !isCountingLoop(next, statements[index + 1])
    ) {
      return [];
    }
    group.push(index);
    index += 1;
  }
  return group;
}

export function countingLoops(statements) {
  const result = [];
  const counters = new Set();
  for (let index = 0; index < statements.length; index += 1) {
    const start = statements[index];
    const loop = statements[index + 1];
    for (const member of counterGroup(statements, index)) {
      counters.add(member);
    }
    if (!counters.has(index)) {
      result.push(start);
      continue;
    }
    result.push(
      withOrigin(
        {
          kind: 'CountingLoop',
          variable: start.name,
          start: start.value,
          end: loop.condition.right,
          body: { ...loop.body, statements: loop.body.statements.slice(0, -1) },
        },
        combineOrigins([
          ...expressionOrigins(start),
          ...expressionOrigins(loop),
          ...expressionOrigins(loop.body.statements.at(-1)),
        ])
      )
    );
    index += 1;
  }
  return result;
}

// A comparison, a logical operation or a call to a function that returns
// one. Machine code keeps all of them as the integers 0 and 1.
function isTruthValue(expression, booleanFunctions) {
  switch (expression.kind) {
    case 'Boolean':
      return true;
    case 'Unary':
      return expression.operator === 'not';
    case 'Call':
      return booleanFunctions.has(expression.callee);
    case 'Binary':
      return (
        Boolean(opposite[expression.operator]) ||
        ['and', 'or'].includes(expression.operator)
      );
    default:
      return false;
  }
}

// A function whose every returned value is a truth value returns a boolean.
function returnsTruthValue(body, booleanFunctions) {
  const values = [];
  walk(body, (current) => {
    if (current.kind === 'Return') {
      values.push(current.value);
    }
  });
  return (
    values.length > 0 &&
    values.every((value) => value && isTruthValue(value, booleanFunctions))
  );
}

// Lift a machine program read by machine-reader.js into a meta program
// before type inference.
export function liftProgram(machine) {
  const functions = new Map(
    machine.functions.map((item) => [item.name, item.returns])
  );
  // Machine code returns booleans as integers. Which functions return truth
  // values decides how their callers are read, so lifting repeats until
  // that set no longer changes.
  let booleanFunctions = new Set();
  const liftAll = () =>
    machine.functions.map((item) =>
      new FunctionLifting(item, functions, booleanFunctions).lift()
    );
  let lifted = liftAll();
  for (let round = 0; round <= machine.functions.length; round += 1) {
    const found = new Set(
      machine.functions
        .filter(
          (item, index) =>
            item.returns &&
            returnsTruthValue(lifted[index].body, booleanFunctions)
        )
        .map((item) => readMachineSymbol(item.name))
    );
    if (
      [...found].every((item) => booleanFunctions.has(item)) &&
      found.size === booleanFunctions.size
    ) {
      break;
    }
    booleanFunctions = found;
    lifted = liftAll();
  }
  const returnType = (item) => {
    if (!item.returns) {
      return 'nothing';
    }
    if (
      ['real', 'text'].includes(item.returnType) ||
      item.returnType?.startsWith('array')
    ) {
      return item.returnType;
    }
    return booleanFunctions.has(readMachineSymbol(item.name))
      ? 'boolean'
      : 'integer';
  };
  return raiseTruthFunctions({
    kind: 'Program',
    comments: machine.comments,
    imports: [],
    functions: machine.functions.map((item, index) => ({
      kind: 'Function',
      name: readMachineSymbol(item.name),
      ...lifted[index],
      returnType: returnType(item),
      comments: item.comments,
    })),
    main: new FunctionLifting(machine.main, functions, booleanFunctions).lift()
      .body,
    mainComments: machine.main.comments,
  });
}

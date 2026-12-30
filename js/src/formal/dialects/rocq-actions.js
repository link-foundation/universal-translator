import { realValue } from '../numbers.js';
import { ioOperations } from '../../meta/io.js';
import { runtimeOperation } from '../../meta/runtime-operations.js';
import { node, rewrite, walk } from '../../meta/tree.js';

export const unitArgument = { kind: 'Unit' };

export function checkTextListCall(parser, head, values) {
  if (
    head.kind !== 'Name' ||
    !['HostIO.text_filled', 'HostIO.text_with_item'].includes(head.name)
  ) {
    return;
  }
  const arity = head.name === 'HostIO.text_filled' ? 2 : 3;
  if (
    !parser.hostLibraryLoaded ||
    values.length !== arity ||
    values.includes(unitArgument) ||
    ['ut_struct', 'ut_struct_zero'].includes(values[0]?.name)
  ) {
    throw new Error(
      `${head.name} requires Load common_library_io and ${arity} arguments`
    );
  }
}

export function rebind(variable, value) {
  if (
    value.kind === 'Call' &&
    value.callee === 'List.app' &&
    value.arguments.length === 2
  ) {
    const [array, tail] = value.arguments;
    if (
      array.kind === 'Name' &&
      array.name === variable &&
      tail.kind === 'ArrayLiteral' &&
      tail.elements.length === 1
    ) {
      return node('ArrayAppend', { array, value: tail.elements[0] });
    }
  }
  if (
    value.kind === 'Call' &&
    ['with_item', 'real_with_item', 'HostIO.text_with_item'].includes(
      value.callee
    ) &&
    value.arguments[0]?.name === variable
  ) {
    const [, index, element] = value.arguments;
    return node('IndexAssignment', {
      name: variable,
      index,
      value: element,
    });
  }
  return node('Assignment', { name: variable, operator: '=', value });
}

export function listApplication(callee, values) {
  const [first, second] = values;
  switch (callee) {
    case 'item':
    case 'HostIO.text_item':
    case 'real_item':
      return node('Index', { array: first, index: second });
    case 'size':
    case 'HostIO.text_size':
    case 'real_size':
      return node('Length', { array: first });
    case 'filled':
      return node('NewArray', { length: first, fill: second });
    case 'HostIO.text_filled':
      return node('NewArray', {
        length: first,
        fill: second,
        type: 'array<text>',
      });
    case 'real_filled':
      return node('NewArray', {
        length: first,
        fill: second,
        type: 'array<real>',
      });
    default:
      return node('Call', { callee, arguments: values });
  }
}

const ioBindings = new Map(
  [...ioOperations].map(([kind, spec]) => [
    kind,
    `HostIO.${spec.name.replaceAll('-', '_')}`,
  ])
);
ioBindings.set('ProcessArguments', 'HostIO.process_arguments');
ioBindings.set('ReadByte', 'HostIO.read_byte');
ioBindings.set('WriteByte', 'HostIO.write_byte');
ioBindings.set('RandomBelow', 'HostIO.random_below');

export const directOutput = (kind) => {
  const spec = ioOperations.get(kind);
  return (
    kind === 'WriteByte' ||
    ((spec?.stream || spec?.filesystem) && spec.result === 'nothing')
  );
};
export const outputActions = new Set(
  [...ioBindings]
    .filter(([kind]) => directOutput(kind))
    .map(([, name]) => name.slice('HostIO.'.length))
);

const inputPrefix = 'ut_io_value_';
const inputActions = new Set([
  ...[...ioBindings.values()].map((binding) => binding.slice('HostIO.'.length)),
  'result',
  'and_values',
  'or_values',
]);
export const actionScope = () => ({ inputs: new Map(), pending: [] });

function containsDraw(tree) {
  let found = false;
  walk(tree, (part) => {
    found ||= part.kind === 'RandomBelow';
  });
  return found;
}

// Only eager positions may inline a draw that already ran outside them.
const eagerFields = {
  ArrayLiteral: ['elements'],
  ArrayAppend: ['value'],
  Assignment: ['value'],
  Binary: ['left', 'right'],
  Call: ['arguments'],
  CountingLoop: ['start', 'end'],
  Declaration: ['value'],
  Evaluate: ['expression'],
  ForEach: ['array'],
  If: ['condition'],
  Index: ['array', 'index'],
  IndexAssignment: ['index', 'value'],
  Length: ['array'],
  NewArray: ['length', 'fill'],
  Print: ['value'],
  PrintError: ['value'],
  Return: ['value'],
  Unary: ['operand'],
};

function verifyInputOrder(tree, { inputs, pending }, references) {
  const actions = new Map(pending);
  const seen = new Set();
  let next = 0;
  const invalid = () => {
    throw new Error('Rocq bounded draw binds must run once, in source order');
  };
  function visit(part) {
    if (!part) {
      return;
    }
    if (Array.isArray(part)) {
      part.forEach(visit);
      return;
    }
    if (part.kind === 'Name' && inputs.has(part.name)) {
      if (!actions.has(part.name) || seen.has(part.name)) {
        invalid();
      }
      seen.add(part.name);
      visit(actions.get(part.name));
      if (
        pending[next++]?.[0] !== part.name ||
        references.get(part.name) !== 2
      ) {
        invalid();
      }
      return;
    }
    const guarded =
      part.kind === 'Binary' && ['and', 'or'].includes(part.operator);
    const fields = guarded
      ? ['left']
      : (eagerFields[part.kind] ??
        (ioBindings.has(part.kind) ? ['arguments'] : []));
    fields.forEach((field) => visit(part[field]));
  }
  visit(tree);
  if (next !== pending.length) {
    invalid();
  }
}
const hostPrimitive = (kind) =>
  kind === 'CollectionCall' || ioBindings.has(kind);
export const hasHostIo = (program, effects, includePrint = false) => {
  let usesIo = false;
  walk(program, ({ kind, callee }) => {
    usesIo ||=
      (includePrint && kind === 'Print') ||
      kind === 'PrintError' ||
      hostPrimitive(kind) ||
      (kind === 'Call' && effects?.has(callee));
  });
  return usesIo;
};

export function hostFunctions(functions) {
  const effects = new Set();
  let count;
  do {
    count = effects.size;
    for (const { name: identifier, body, returnType } of functions) {
      // A pure value discards the output buffer. Procedures already return actions.
      const returnsValue = Boolean(returnType && returnType !== 'nothing');
      if (!effects.has(identifier) && hasHostIo(body, effects, returnsValue)) {
        effects.add(identifier);
      }
    }
  } while (count !== effects.size);
  return effects;
}

export const ioParser = (Base) =>
  class RocqIOParser extends Base {
    resolveInputs(tree, inputs) {
      return inputs.size
        ? rewrite(tree, (part) =>
            part.kind === 'Name' ? (inputs.get(part.name) ?? part) : part
          )
        : tree;
    }

    consumeInputs(tree, scope) {
      if (
        scope.pending.length &&
        (containsDraw(tree) ||
          scope.pending.some(([, action]) => containsDraw(action)))
      ) {
        this.inputReferences ??= new Map();
        if (!this.inputReferences.size) {
          for (const { type, value } of this.tokens) {
            if (type === 'name' && value.startsWith(inputPrefix)) {
              this.inputReferences.set(
                value,
                (this.inputReferences.get(value) ?? 0) + 1
              );
            }
          }
        }
        verifyInputOrder(tree, scope, this.inputReferences);
      }
      scope.pending.length = 0;
      return this.resolveInputs(tree, scope.inputs);
    }

    hostOutput() {
      const call = this.expression();
      if (call.callee !== 'HostIO.write_byte') {
        return call;
      }
      if (!this.hostLibraryLoaded || call.arguments.length !== 1) {
        throw new Error('Invalid Rocq byte output');
      }
      return runtimeOperation('WriteByte', call.arguments);
    }

    statusValue(value) {
      if (value.callee !== 'HostIO.exit_status') {
        return value;
      }
      if (!this.hostLibraryLoaded || value.arguments.length !== 1) {
        throw new Error('Invalid Rocq exit status');
      }
      return value.arguments[0];
    }

    randomBinding() {
      return (
        this.peek().type === 'name' &&
        this.is('<-', 1) &&
        this.is('HostIO', 2) &&
        this.is('.', 3) &&
        this.is('random_below', 4)
      );
    }

    randomAction() {
      if (!this.hostLibraryLoaded) {
        throw new Error('Rocq bounded draws require Load common_library_io.');
      }
      const call = this.expression();
      const draw =
        call.kind === 'Call' &&
        call.callee === 'HostIO.random_below' &&
        runtimeOperation('RandomBelow', call.arguments);
      if (!draw) {
        throw new Error('Rocq bounded draws require a valid constant bound');
      }
      return draw;
    }

    byteInput(action) {
      if (action.kind === 'Call' && action.callee === 'HostIO.read_byte') {
        if (!this.hostLibraryLoaded || action.arguments.length) {
          throw new Error('Invalid Rocq byte input');
        }
        action = runtimeOperation('ReadByte', []);
      }
      return action;
    }

    inputBinding({ inputs, pending }) {
      if (
        !this.peek().value.startsWith(inputPrefix) ||
        !this.is('<-', 1) ||
        !this.is('HostIO', 2) ||
        !this.is('.', 3) ||
        (!inputActions.has(this.peek(4).value) &&
          !/^(?:map|stack|queue)_/.test(this.peek(4).value))
      ) {
        return false;
      }
      const variable = this.next().value;
      this.expect('<-');
      let action;
      const operation = { and_values: 'and', or_values: 'or' }[
        this.peek(2).value
      ];
      if (operation) {
        this.position += 3;
        this.expect('(');
        const left = this.inputValue();
        this.expect(')');
        this.expect('(');
        const right = this.inputValue();
        this.expect(')');
        action = node('Binary', { operator: operation, left, right });
      } else {
        action = this.is('random_below', 2)
          ? this.randomAction()
          : this.expression();
      }
      if (
        action.kind === 'Call' &&
        /^HostIO\.(?:map|stack|queue)_/.test(action.callee)
      ) {
        if (!this.hostLibraryLoaded) {
          throw new Error('Rocq collections require Load common_library_io.');
        }
        action.callee = action.callee.replace('HostIO.', 'CommonLibrary.');
      }
      action = this.byteInput(action);
      pending.push([variable, action]);
      inputs.set(variable, this.resolveInputs(action, inputs));
      this.expect(';;');
      return true;
    }

    inputValue() {
      const scope = actionScope();
      while (this.inputBinding(scope)) {
        // Each action binds the value used by the remaining expression.
      }
      this.expect('pure');
      return this.consumeInputs(this.atom(), scope);
    }
  };

// Host actions produce values through monadic binds.
export const ioEmitter = (Base) =>
  class RocqIOEmitter extends Base {
    indexAssignment({ name: array, index, value }) {
      const type = this.variables.get(array);
      const real = type === 'array<real>';
      const operation =
        type === 'array<text>'
          ? 'HostIO.text_with_item'
          : real
            ? 'real_with_item'
            : 'with_item';
      const item = real ? realValue(value, 'real', this.syntax) : value;
      return this.line(
        `let ${array} := ${operation} ${array} ${this.expression(index, 8)} ${this.expression(item, 8)} in`
      );
    }

    ioAction(expression) {
      if (expression.kind === 'CollectionCall') {
        return this.application(
          expression.callee.replace('CommonLibrary.', 'HostIO.'),
          expression.arguments,
          0
        );
      }
      if (expression.kind === 'Call') {
        return `HostIO.result ${this.expression(expression, 8)}`;
      }
      const values =
        expression.kind === 'ProcessArguments'
          ? [node('Boolean', { value: expression.includeProgram })]
          : expression.arguments;
      return this.application(ioBindings.get(expression.kind), values, 0);
    }

    bindInputs(statement) {
      const bound = { ...statement };
      const fields = ['index', 'value', 'expression', 'start', 'end', 'array'];
      if (statement.kind === 'If') {
        fields.push('condition');
      }
      for (const field of fields) {
        if (bound[field]) {
          bound[field] = this.bindExpression(
            bound[field],
            (line) => this.line(line),
            statement.kind === 'Evaluate' && field === 'expression'
          );
        }
      }
      return bound;
    }

    // Bind host actions in evaluation order. A guarded operand owns its binds.
    bindExpression(expression, line, directWrite = false) {
      if (Array.isArray(expression)) {
        return expression.map((item) => this.bindExpression(item, line));
      }
      if (!expression?.kind) {
        return expression;
      }
      let action;
      if (
        expression.kind === 'Binary' &&
        ['and', 'or'].includes(expression.operator) &&
        hasHostIo(expression.right, this.ioFunctions)
      ) {
        action = `HostIO.${expression.operator}_values (${this.inputValue(expression.left)}) (${this.inputValue(expression.right)})`;
      } else {
        expression = Object.fromEntries(
          Object.entries(expression).map(([field, value]) => [
            field,
            this.bindExpression(value, line),
          ])
        );
        if (
          (hostPrimitive(expression.kind) &&
            (!directWrite || !directOutput(expression.kind))) ||
          (expression.kind === 'Call' &&
            this.ioFunctions.has(expression.callee))
        ) {
          action = this.ioAction(expression);
        }
      }
      if (!action) {
        return expression;
      }
      let variable;
      do {
        variable = `${inputPrefix}${++this.inputCount}`;
      } while (this.usedNames.has(variable));
      line(`${variable} <- ${action} ;;`);
      return node('RocqBoundValue', { name: variable, type: expression.type });
    }

    inputValue(expression) {
      const lines = [];
      const value = this.bindExpression(expression, (line) => lines.push(line));
      lines.push(`pure (${this.expression(value)})`);
      return lines.join(' ');
    }
  };

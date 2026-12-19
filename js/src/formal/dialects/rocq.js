// Rocq: a program is a set of pure functions that compute its output as a
// string. The runtime in the header of every program (languages.js) gives
// statements a meaning: an action takes the output written so far and either
// goes on with a state or returns a result. Statements are joined with
// `;;`, a variable is a `let` that a later `let` shadows, and an if or a
// loop hands the variables it assigns back as its state:
//
//   '(sum, divisor) <- loop_while (fun '(sum, divisor) => c) (fun '(sum,
//   divisor) => ... pure (sum, divisor)) (sum, divisor) ;;
//
// A function is a Fixpoint whose body is an action: `value (...)` keeps the
// result of a function that returns one, and a procedure is the action
// itself. The last command evaluates `run main`, which Rocq prints.

import { isReal, realText, realValue, withRealOperands } from '../numbers.js';
import { rocqReals } from '../rocq-runtime.js';
import { mappedLine } from '../../translation/emission-map.js';
import { functionSignature } from '../../meta/callables.js';
import { currentLoopControl } from '../../meta/loop-control.js';
import { laterCalls, name, node, text, walk } from '../../meta/tree.js';
import {
  blankNode,
  commentNode,
  defaultValues,
  eachStatement,
} from './shared.js';

import {
  actionScope,
  hasHostIo,
  hostFunctions,
  ioEmitter,
  ioParser,
} from './rocq-actions.js';

// Words that end an application: `if f x then`, `let x := f y in`.
const keywords = new Set([
  'then',
  'else',
  'in',
  'with',
  'if',
  'let',
  'fun',
  'end',
  'match',
  'stop',
  'pure',
]);

function standaloneCallable(item) {
  if (
    item.parameters[0]?.type !== 'real' &&
    !functionSignature(item.parameters[0]?.type)
  ) {
    return false;
  }
  let recursive = false;
  walk(item, (part) => {
    recursive ||=
      (part.kind === 'Call' && part.callee === item.name) ||
      (part.kind === 'FunctionReference' && part.name === item.name);
  });
  return !recursive;
}

// The meta types of Rocq's type spellings.
const metaTypes = {
  Z: 'integer',
  float: 'real',
  'list float': 'array<real>',
  string: 'text',
  bool: 'boolean',
  unit: 'nothing',
  'list Z': 'array',
  'list string': 'array<text>',
  'Action unit unit': 'nothing',
};

// Marks `tt`, the argument of a function without parameters.
const unitArgument = { kind: 'Unit' };

const breaksWhile = ({ kind, body }) =>
  kind === 'While' && currentLoopControl(body, 'break');

// The comparisons, which Rocq spells with a question mark.
const comparisons = {
  less: '<?',
  lessOrEqual: '<=?',
  greater: '>?',
  greaterOrEqual: '>=?',
};

const realOperations = {
  add: 'PrimFloat.add',
  subtract: 'PrimFloat.sub',
  multiply: 'PrimFloat.mul',
  realDivide: 'PrimFloat.div',
  remainder: 'real_remainder',
  equal: 'PrimFloat.eqb',
  less: 'PrimFloat.ltb',
  lessOrEqual: 'PrimFloat.leb',
  greater: 'real_gt',
  greaterOrEqual: 'real_ge',
};
function readRealNegation(operand) {
  return operand.kind === 'Number'
    ? { ...operand, value: -operand.value }
    : node('Unary', { operator: 'negate', operand, type: 'real' });
}

const rocqBinaryOperators = {
  ...Object.fromEntries(
    Object.entries(realOperations).map(([operator, spelling]) => [
      spelling,
      operator,
    ])
  ),
  'Bool.eqb': 'equal',
  'String.eqb': 'equal',
  'Z.quot': 'divide',
  'Z.rem': 'remainder',
};
const realArray = (expression) => expression.type === 'array<real>';

// Ifs and loops, with the state they hand back.
const controlParser = (Base) =>
  class RocqControlParser extends Base {
    // The variables an if or a loop hands back: x <- or '(a, b) <-.
    binder() {
      if (this.is("'")) {
        this.pattern();
        this.expect('<-');
      } else if (this.peek().type === 'name' && this.is('<-', 1)) {
        const binding = this.expectName();
        this.expect('<-');
        return binding;
      }
      return undefined;
    }

    // _, x or '(a, b): the state a function of a loop receives.
    pattern() {
      if (this.accept("'")) {
        this.state();
      } else {
        this.next();
      }
    }

    // tt, x or (a, b): a state, which only threads variables through.
    state() {
      if (!this.accept('(')) {
        this.next();
        return;
      }
      let depth = 1;
      while (depth > 0 && this.peek().type !== 'end') {
        const token = this.next();
        depth += { '(': 1, ')': -1 }[token.value] ?? 0;
      }
    }

    // (if c then ... else ...), loop_while and for_range.
    control(binding) {
      if (this.accept('(')) {
        const statement = this.ifStatement();
        this.expect(')');
        return statement;
      }
      const hostLoop = this.is('HostIO') && this.is('.', 1);
      const breaks = hostLoop && this.is('loop_while_break', 2);
      const effectful = breaks || (hostLoop && this.is('loop_while_io', 2));
      if (effectful || this.accept('loop_while')) {
        if (breaks && !this.hostLibraryLoaded) {
          throw new Error('Rocq loop exit requires Load common_library_io.');
        }
        if (effectful) {
          this.position += 3;
        }
        this.expect('(');
        this.expect('fun');
        this.loopPattern(binding);
        this.expect('=>');
        const condition = effectful ? this.inputValue() : this.expression();
        this.expect(')');
        const { body } = this.loopBody(false, binding, breaks);
        return node('While', { condition, body });
      }
      if (this.is('HostIO') && this.is('.', 1) && this.is('for_each_text', 2)) {
        this.position += 3;
        const array = this.atom();
        const { variable, body } = this.loopBody(true, binding);
        return node('ForEach', { variable, array, body });
      }
      this.expect('for_range');
      const start = this.atom();
      const end = this.atom();
      const { variable, body } = this.loopBody(true, binding);
      return node('CountingLoop', { variable, start, end, body });
    }

    loopPattern(binding) {
      if (binding === undefined) {
        this.pattern();
      } else {
        this.expect(binding);
      }
    }

    // (fun '(a, b) => ...) state, with the counter first in a counting loop.
    loopBody(counting, binding, breaks = false) {
      this.expect('(');
      this.expect('fun');
      const variable = counting ? this.expectName() : undefined;
      const start = this.position;
      this.loopPattern(binding);
      if (breaks) {
        const pattern = this.tokens
          .slice(start, this.position)
          .map(({ value }) => value);
        const state = pattern[0] === "'" ? pattern.slice(1) : pattern;
        this.loopExits.push(state[0] === '_' ? ['tt'] : state);
      } else {
        this.loopExits.push(undefined);
      }
      this.expect('=>');
      const body = this.sequence(binding);
      this.loopExits.pop();
      this.expect(')');
      if (binding === undefined) {
        this.state();
      } else {
        this.expect(binding);
      }
      return { variable, body };
    }

    // if c then ... else if d then ... else ...
    ifStatement() {
      this.expect('if');
      const condition = this.expression();
      this.expect('then');
      const then = this.sequence();
      this.expect('else');
      const scope = actionScope();
      while (this.inputBinding(scope)) {
        // A guarded alternative can bind inputs before testing its condition.
      }
      let otherwise;
      if (this.is('if')) {
        otherwise = this.consumeInputs(this.ifStatement(), scope);
      } else {
        const block = this.sequence(undefined, scope);
        otherwise = block.statements.length ? block : undefined;
      }
      return node('If', { condition, then, otherwise });
    }
  };

function parseConsoleAction(parser, standardError) {
  if (standardError) {
    if (!parser.hostLibraryLoaded) {
      throw new Error('Rocq standard error requires Load common_library_io.');
    }
    parser.next();
    parser.next();
  }
  const newline = parser.next().value.endsWith('_line');
  const value = parser.atom();
  parser.expect(';;');
  return node(standardError ? 'PrintError' : 'Print', { value, newline });
}

// Statements of an action: bindings, prints, ifs and loops.
// A later let in the same action sees the previous value on its right.
// The portable imperative representation needs one declaration per name.
function bindLocal(statement, bindings) {
  if (statement.kind !== 'Declaration') {
    return statement;
  }
  const { name, type, value } = statement;
  if (!bindings.has(name)) {
    bindings.set(name, type);
    return statement;
  }
  if (bindings.get(name) !== type) {
    throw new Error(`Rocq binding ${name} changes type in one action`);
  }
  return node('Assignment', { name, operator: '=', value });
}

const statementParser = (Base) =>
  class RocqStatementParser extends ioParser(controlParser(Base)) {
    // The statements of an action up to the `pure` that ends it, or up to
    // a `stop` that is not followed by more statements.
    sequence(loopState, scope = actionScope()) {
      const bindings = new Map();
      const statements = [];
      while (this.peek().type !== 'end') {
        const token = this.peek();
        if (token.type === 'comment') {
          this.next();
          statements.push(commentNode(token));
        } else if (token.type === 'newline') {
          statements.push(...blankNode(this.next(), statements));
        } else if (this.accept('pure')) {
          if (loopState === undefined) {
            this.state();
            this.consumeInputs(unitArgument, scope);
          } else {
            const value = this.consumeInputs(this.expression(), scope);
            if (value.kind !== 'Name' || value.name !== loopState) {
              statements.push(
                node('Assignment', { name: loopState, operator: '=', value })
              );
            }
          }
          break;
        } else if (this.accept('stop')) {
          statements.push(this.stopStatement(scope));
          if (!this.accept(';;')) {
            break;
          }
        } else if (!this.inputBinding(scope)) {
          const statement = this.consumeInputs(this.statement(), scope);
          statements.push(bindLocal(statement, bindings));
        }
      }
      return node('Block', { statements });
    }

    stopStatement(scope) {
      if (
        this.is('(') &&
        this.is('HostIO', 1) &&
        this.is('.', 2) &&
        this.is('break_loop', 3)
      ) {
        const state = this.loopExits.at(-1);
        if (!state) {
          throw new Error('Rocq break requires an enclosing breakable loop');
        }
        this.position += 4;
        for (const token of state) {
          this.expect(token);
        }
        this.expect(')');
        this.consumeInputs(unitArgument, scope);
        return node('LoopControl', { action: 'break' });
      }
      let value = this.consumeInputs(this.expression(), scope);
      for (
        let depth = this.loopExits.filter(Boolean).length;
        depth > 0;
        depth--
      ) {
        if (
          value.kind !== 'Call' ||
          value.callee !== 'HostIO.return_from_loop' ||
          value.arguments.length > 1
        ) {
          throw new Error(
            'Rocq return must propagate through enclosing breakable loops'
          );
        }
        value = value.arguments[0] ?? unitArgument;
      }
      return node('Return', {
        value: value === unitArgument ? undefined : value,
      });
    }

    standardErrorAction() {
      return (
        this.is('HostIO') &&
        this.is('.', 1) &&
        (this.is('print_error', 2) || this.is('print_error_line', 2))
      );
    }

    statement() {
      if (this.randomBinding()) {
        const variable = this.expectName();
        this.expect('<-');
        const value = this.randomAction();
        this.expect(';;');
        return variable === '_'
          ? node('Evaluate', { expression: value })
          : node('Declaration', { name: variable, type: 'integer', value });
      }
      if (this.is('let')) {
        return this.letStatement();
      }
      const standardError = this.standardErrorAction();
      if (standardError || this.is('print_line') || this.is('print')) {
        return parseConsoleAction(this, standardError);
      }
      if (this.accept('call')) {
        const expression = this.atom();
        this.expect(';;');
        return node('Evaluate', { expression });
      }
      if (
        this.is('HostIO') &&
        this.is('.', 1) &&
        (this.is('write_file', 2) || this.is('write_file_bytes', 2))
      ) {
        const expression = this.expression();
        this.expect(';;');
        return node('Evaluate', { expression });
      }
      const statement = this.control(this.binder());
      this.expect(';;');
      return statement;
    }

    // let x : Z := v in, let x := v in and let _ := f x in.
    letStatement() {
      this.next();
      const variable = this.expectName();
      const type = this.accept(':') ? this.typeUntil(':=') : undefined;
      this.expect(':=');
      const value = this.expression();
      this.expect('in');
      if (variable === '_') {
        return node('Evaluate', { expression: value });
      }
      if (type) {
        return node('Declaration', { name: variable, type, value });
      }
      if (
        value.kind === 'Call' &&
        ['with_item', 'real_with_item'].includes(value.callee) &&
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
  };

// Applications, literals and lists.
const expressionParser = (Base) =>
  class RocqExpressionParser extends statementParser(Base) {
    constructor(tokens, syntax) {
      super(tokens, syntax);
      this.loopExits = [];
      for (const [operator, spelled] of Object.entries(comparisons)) {
        this.levels[3][operator] = [...this.levels[3][operator], spelled];
      }
    }

    // negb (a =? b) is a != b.
    unary() {
      const expression = super.unary();
      if (
        expression.kind === 'Unary' &&
        expression.operator === 'not' &&
        expression.operand.kind === 'Binary' &&
        expression.operand.operator === 'equal'
      ) {
        return node('Binary', {
          ...expression.operand,
          operator: 'notEqual',
        });
      }
      return expression;
    }

    // Whether the next token starts an argument of an application.
    startsAtom() {
      const token = this.peek();
      if (token.type === 'number' || token.type === 'text') {
        return true;
      }
      if (token.type === 'name') {
        return !keywords.has(token.value);
      }
      return this.is('(') || this.is('[');
    }

    // f a b: a name applied to the atoms after it.
    postfix() {
      const head = this.atom();
      if (head.kind !== 'Name' || !this.startsAtom()) {
        return head;
      }
      const values = [];
      while (this.startsAtom()) {
        values.push(this.atom());
      }
      if (['ut_struct', 'ut_struct_zero'].includes(values[0]?.name)) {
        values.shift();
      }
      return this.application(
        head.name,
        values.filter((value) => value !== unitArgument)
      );
    }

    // The runtime functions the emitter writes for meta operations.
    application(callee, values) {
      const [first, second] = values;
      const operator = rocqBinaryOperators[callee];
      if (operator) {
        return node('Binary', { operator, left: first, right: second });
      }
      switch (callee) {
        case 'real_of_integer':
          return first;
        case 'PrimFloat.opp':
          return readRealNegation(first);
        case 'show':
        case 'HostIO.result':
          return first;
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

    // A literal, a parenthesized expression, a list [a; b] or a dotted
    // name.
    atom() {
      if (this.accept('(')) {
        const inner = this.expression();
        this.expect(')');
        return inner;
      }
      if (this.accept('fun')) {
        const parameter = this.expectName();
        this.expect('=>');
        return node('Lambda', {
          parameters: [parameter],
          body: this.expression(),
        });
      }
      if (this.accept('[')) {
        const elements = [];
        while (!this.accept(']')) {
          elements.push(this.expression());
          this.accept(';');
        }
        return node('ArrayLiteral', { elements });
      }
      if (
        this.peek().type === 'number' &&
        this.is('%', 1) &&
        this.is('float', 2)
      ) {
        const value = super.primary();
        this.expect('%');
        this.expect('float');
        return { ...value, type: 'real' };
      }
      if (this.peek().type !== 'name') {
        return super.primary();
      }
      if (this.is('true') || this.is('false')) {
        return node('Boolean', { value: this.next().value === 'true' });
      }
      if (this.accept('tt')) {
        return unitArgument;
      }
      let written = this.next().value;
      while (this.is('.') && this.peek(1).type === 'name') {
        this.next();
        written += `.${this.next().value}`;
      }
      return name(written);
    }
  };

function skipNewlines(parser) {
  while (parser.peek().type === 'newline') {
    parser.next();
  }
}

function resultStatement(parser) {
  skipNewlines(parser);
  const conditional = parser.accept('if');
  const value = parser.expression();
  skipNewlines(parser);
  if (!conditional) {
    return node('Return', { value });
  }
  parser.expect('then');
  const then = node('Block', { statements: [resultStatement(parser)] });
  parser.expect('else');
  const otherwise = node('Block', { statements: [resultStatement(parser)] });
  return node('If', { condition: value, then, otherwise });
}

// Definitions and fixpoints can return a pure term or an action result.
function definitionBody(parser, action, returnType) {
  skipNewlines(parser);
  const wrapped = parser.is('value') && parser.is('(', 1);
  if (!wrapped && !action && returnType !== 'nothing') {
    const result = resultStatement(parser);
    if (!parser.is('with')) {
      parser.expect('.');
    }
    return node('Block', { statements: [result] });
  }
  if (wrapped) {
    parser.next();
  }
  parser.expect('(');
  const body = parser.sequence();
  parser.expect(')');
  parser.accept('.');
  // `stop default` only gives a value to a function whose last
  // statement does not return.
  const last = body.statements.at(-1);
  if (last?.kind === 'Return' && last.value?.name === 'default') {
    body.statements.pop();
  }
  return body;
}

const parser = (Base) =>
  class RocqParser extends expressionParser(Base) {
    item() {
      const token = this.peek();
      if (token.type === 'comment') {
        this.next();
        return commentNode(token);
      }
      if (this.is('Load')) {
        const words = this.skipCommand();
        this.hostLibraryLoaded ||= words.join(' ') === 'Load common_library_io';
        return node('Import', { text: `${words.join(' ')}.` });
      }
      // #[bypass_check(guard)] lets a function call itself freely.
      if (this.is('#') && this.is('[', 1)) {
        while (!this.accept(']')) {
          this.next();
        }
        return node('Statements', { statements: [] });
      }
      if (this.is('Fixpoint') || this.is('with') || this.is('Definition')) {
        return this.definition();
      }
      if (this.is('Eval')) {
        const output = this.evaluation();
        if (output) {
          return output;
        }
      }
      // The generated Eval command displays output from the main action.
      this.skipCommand();
      return node('Statements', { statements: [] });
    }

    evaluation() {
      if (
        !(this.is('compute', 1) || this.is('vm_compute', 1)) ||
        !this.is('in', 2)
      ) {
        return undefined;
      }
      if (this.peek(3).type === 'text' && this.is('.', 4)) {
        return this.literalOutput();
      }
      const close = this.closingParenthesis(3);
      if (
        close === undefined ||
        !this.is(':', close - 2) ||
        !this.is('Z', close - 1) ||
        !this.is('.', close + 1)
      ) {
        return undefined;
      }
      this.position += 4;
      const value = this.expression();
      this.expect(':');
      this.expect('Z');
      this.expect(')');
      this.expect('.');
      return node('Print', { value, newline: true });
    }

    literalOutput() {
      this.next(); // Eval
      this.next(); // compute or vm_compute
      this.expect('in');
      const { value } = this.atom();
      this.expect('.');
      if (value === '') {
        return node('Statements', { statements: [] });
      }
      const newline = value.endsWith('\n');
      return node('Print', {
        value: text(newline ? value.slice(0, -1) : value),
        newline,
      });
    }

    // The words of a command up to the full stop that ends it.
    skipCommand() {
      const words = [];
      while (!this.is('.') && this.peek().type !== 'end') {
        words.push(this.next().value);
      }
      this.next();
      return words;
    }

    // The words of a type up to the symbol that ends it.
    typeUntil(stop) {
      const words = [];
      while (!this.is(stop) && this.peek().type !== 'end') {
        words.push(this.next().value);
      }
      const spelled = words.join(' ');
      const result = /^Action \( (.+?) \) \(/u.exec(spelled)?.[1];
      return metaTypes[result ?? spelled] ?? spelled;
    }

    definition() {
      this.next();
      const functionName = this.expectName();
      const parameters = [];
      while (this.accept('(')) {
        const parameter = this.expectName();
        this.expect(':');
        const type = this.typeUntil(')');
        this.expect(')');
        // (no_arguments : unit) stands for no parameters.
        if (
          type !== 'nothing' &&
          !(parameter === 'ut_struct' && type === 'nat')
        ) {
          parameters.push({ name: parameter, type });
        }
      }
      if (this.accept('{')) {
        this.typeUntil('}');
        this.expect('}');
      }
      this.expect(':');
      const action = this.is('Action');
      const returnType = this.typeUntil(':=');
      this.expect(':=');
      return node('Function', {
        name: functionName,
        parameters,
        returnType,
        body: definitionBody(this, action, returnType),
      });
    }
  };

// The variables a block assigns that it did not declare, in order: the
// state an if or a loop hands back.
function assignedVariables(block) {
  const declared = new Set();
  const assigned = [];
  eachStatement(block, (statement) => {
    if (statement.kind === 'Declaration') {
      declared.add(statement.name);
    } else if (statement.kind === 'CountingLoop') {
      declared.add(statement.variable);
    } else if (
      ['Assignment', 'IndexAssignment'].includes(statement.kind) &&
      !declared.has(statement.name) &&
      !assigned.includes(statement.name)
    ) {
      assigned.push(statement.name);
    }
  });
  return assigned;
}

// Whether a block ends by returning, so it hands back no state.
const terminates = (statement) =>
  statement?.kind === 'Return' ||
  (statement?.kind === 'LoopControl' && statement.action === 'break');
const returns = (block) => terminates(block?.statements.at(-1));

// Whether every path through an if returns.
function alwaysReturns(statement) {
  if (!returns(statement.then)) {
    return false;
  }
  const rest = statement.otherwise;
  return rest?.kind === 'If' ? alwaysReturns(rest) : returns(rest);
}

// How a state of the given variables is bound, received and handed back.
function stateSpellings(variables) {
  if (variables.length === 0) {
    return { binder: '', pattern: '_', value: 'tt' };
  }
  if (variables.length === 1) {
    const [only] = variables;
    return { binder: `${only} <- `, pattern: only, value: only };
  }
  const tuple = `(${variables.join(', ')})`;
  return { binder: `'${tuple} <- `, pattern: `'${tuple}`, value: tuple };
}

// Control flow passes updated variables as action state.
const controlEmitter = (Base) =>
  class RocqControlEmitter extends ioEmitter(Base) {
    ifStatement(statement) {
      const state = stateSpellings(
        alwaysReturns(statement)
          ? []
          : assignedVariables({ statements: [statement] })
      );
      this.line(
        `${state.binder}(if ${this.expression(statement.condition)} then`
      );
      this.action(statement.then, state.value);
      let rest = statement.otherwise;
      while (rest?.kind === 'If') {
        if (hasHostIo(rest.condition, this.ioFunctions)) {
          this.line('else');
          this.depth += 1;
          const value = this.bindExpression(rest.condition, (line) =>
            this.line(line)
          );
          this.line(`if ${this.expression(value)} then`);
          this.depth -= 1;
        } else {
          this.line(`else if ${this.expression(rest.condition)} then`);
        }
        this.action(rest.then, state.value);
        rest = rest.otherwise;
      }
      this.line('else');
      this.action(rest, state.value);
      this.append(') ;;');
    }

    whileStatement(statement) {
      const { condition, body } = statement;
      const state = stateSpellings(assignedVariables(body));
      const breaks = breaksWhile(statement);
      const effectful = this.hostIo && hasHostIo(condition, this.ioFunctions);
      const loop = breaks
        ? 'HostIO.loop_while_break'
        : effectful
          ? 'HostIO.loop_while_io'
          : 'loop_while';
      const check =
        effectful || breaks
          ? this.inputValue(condition)
          : this.expression(condition);
      this.line(
        `${state.binder}${loop} (fun ${state.pattern} => ${check}) (fun ${state.pattern} =>`
      );
      if (breaks) {
        this.loopExits.push(state.value);
      }
      this.action(body, state.value);
      if (breaks) {
        this.loopExits.pop();
      }
      this.append(`) ${state.value} ;;`);
    }

    countingLoop({ variable, start, end, body }) {
      if (currentLoopControl(body, 'break')) {
        throw new Error('Cannot emit loop break in a Rocq counting loop');
      }
      const state = stateSpellings(assignedVariables(body));
      this.line(
        `${state.binder}for_range ${this.expression(start, 8)} ${this.expression(end, 8)} (fun ${variable} ${state.pattern} =>`
      );
      this.action(body, state.value);
      this.append(`) ${state.value} ;;`);
    }

    forEachLoop({ variable, array, body }) {
      if (currentLoopControl(body, 'break')) {
        throw new Error('Cannot emit loop break in a Rocq text iteration');
      }
      const state = stateSpellings(assignedVariables(body));
      this.line(
        `${state.binder}HostIO.for_each_text ${this.expression(array, 8)} (fun ${variable} ${state.pattern} =>`
      );
      this.action(body, state.value);
      this.append(`) ${state.value} ;;`);
    }
  };

// Statements of an action.
const statementEmitter = (Base) =>
  class RocqStatementEmitter extends controlEmitter(Base) {
    constructor(syntax) {
      super(syntax);
      this.unit = '  ';
    }

    comment(text) {
      this.line(`(* ${text} *)`);
    }

    quote(value) {
      return `"${value.replace(/"/g, '""')}"`;
    }

    // Adds text to the last line written.
    append(text) {
      const last = this.lines.length - 1;
      this.lines[last] = mappedLine(
        this,
        `${this.lines[last]}${text}`,
        this.lines[last]
      );
    }

    // The statements of a block, one level deeper, and the state it hands
    // back unless it returns.
    action(block, value) {
      this.depth += 1;
      this.statements(block?.statements ?? []);
      if (!returns(block)) {
        this.line(`pure ${value}`);
      }
      this.depth -= 1;
    }

    // Statements of which a last return ends the action: no `;;` follows.
    statements(statements) {
      statements.forEach((statement, index) =>
        this.statement(
          index === statements.length - 1 && terminates(statement)
            ? { ...statement, final: true }
            : statement
        )
      );
    }

    printAction({ kind, newline, value }) {
      const printer = kind === 'PrintError' ? 'HostIO.print_error' : 'print';
      const suffix = newline ? '_line' : '';
      return this.line(`${printer}${suffix} ${this.printed(value)} ;;`);
    }

    statement(statement) {
      if (this.hostIo) {
        statement = this.bindInputs(statement);
      }
      switch (statement.kind) {
        case 'Print':
        case 'PrintError':
          return this.printAction(statement);
        case 'Evaluate':
          return this.evaluate(statement.expression);
        case 'Return':
          return this.returnStatement(statement);
        case 'LoopControl':
          return this.loopControl(statement);
        case 'Declaration':
          return this.line(this.declaration(statement));
        case 'Assignment':
          return this.line(
            `let ${statement.name} := ${this.expression(realValue(statement.value, this.variables.get(statement.name), this.syntax))} in`
          );
        case 'IndexAssignment':
          return this.indexAssignment(statement);
        case 'If':
          return this.ifStatement(statement);
        case 'While':
          return this.whileStatement(statement);
        case 'CountingLoop':
          return this.countingLoop(statement);
        case 'ForEach':
          return this.forEachLoop(statement);
        default:
          return super.statement(statement);
      }
    }

    returnStatement(statement) {
      let value = statement.value
        ? this.expression(
            realValue(statement.value, this.returnType, this.syntax),
            8
          )
        : 'tt';
      for (let depth = this.loopExits.length; depth > 0; depth--) {
        value = `(HostIO.return_from_loop ${value})`;
      }
      return this.line(`stop ${value}${statement.final ? '' : ' ;;'}`);
    }

    loopControl(statement) {
      if (statement.action === 'break' && this.loopExits.length) {
        return this.line(
          `stop (HostIO.break_loop ${this.loopExits.at(-1)})${statement.final ? '' : ' ;;'}`
        );
      }
      return super.statement(statement);
    }

    evaluate(expression) {
      if (['WriteFile', 'WriteFileBytes'].includes(expression.kind)) {
        return this.line(`${this.ioAction(expression)} ;;`);
      }
      // A value nobody reads is bound to _.
      const producesValue =
        expression.kind === 'RocqBoundValue' ||
        (expression.type && expression.type !== 'nothing');
      return this.line(
        producesValue
          ? `let _ := ${this.expression(expression)} in`
          : `call ${this.expression(expression, 8)} ;;`
      );
    }

    indexAssignment({ name: array, index, value }) {
      const real = this.variables.get(array) === 'array<real>';
      const operation = real ? 'real_with_item' : 'with_item';
      const item = real ? realValue(value, 'real', this.syntax) : value;
      return this.line(
        `let ${array} := ${operation} ${array} ${this.expression(index, 8)} ${this.expression(item, 8)} in`
      );
    }

    // A printed value is text: a literal, joined parts or a shown value.
    printed(value) {
      if (value.kind === 'Text') {
        return this.quote(value.value);
      }
      if (value.kind === 'Interpolation') {
        return this.expression(value, 8);
      }
      return `(show ${this.expression(value, 8)})`;
    }

    declaration(statement) {
      const { name: variable, value } = statement;
      const type = statement.type ?? 'integer';
      this.variables.set(variable, type);
      const initial =
        value ??
        (type === 'array<real>'
          ? node('ArrayLiteral', { elements: [] })
          : (defaultValues[type] ?? defaultValues.integer));
      return `let ${variable} : ${this.type(type)} := ${this.expression(realValue(initial, type, this.syntax))} in`;
    }
  };

// Expressions: applications, operators and lists.
const applicationEmitter = (Base) =>
  class RocqApplicationEmitter extends statementEmitter(Base) {
    functionCall({ callee, arguments: arguments_ }, parent) {
      const parameters = this.functions.get(callee)?.parameters;
      return this.application(
        callee,
        arguments_.map((argument, index) =>
          realValue(argument, parameters?.[index]?.type, this.syntax)
        ),
        parent
      );
    }

    arrayExpression(expression, parent) {
      switch (expression.kind) {
        case 'RocqBoundValue':
          return expression.name;
        case 'ArrayLiteral':
          return `[${expression.elements.map((element) => this.expression(realValue(element, realArray(expression) ? 'real' : undefined, this.syntax))).join('; ')}]`;
        case 'NewArray':
          return this.application(
            realArray(expression) ? 'real_filled' : 'filled',
            [
              expression.length,
              realValue(
                expression.fill,
                realArray(expression) ? 'real' : undefined,
                this.syntax
              ),
            ],
            parent
          );
        case 'Index':
          return this.application(
            this.hostIo && expression.array.type === 'array<text>'
              ? 'HostIO.text_item'
              : realArray(expression.array)
                ? 'real_item'
                : 'item',
            [expression.array, expression.index],
            parent
          );
        case 'Length':
          return this.application(
            this.hostIo && expression.array.type === 'array<text>'
              ? 'HostIO.text_size'
              : realArray(expression.array)
                ? 'real_size'
                : 'size',
            [expression.array],
            parent
          );
        default:
          return super.expression(expression, parent);
      }
    }
  };

const expressionEmitter = (Base) =>
  class RocqExpressionEmitter extends applicationEmitter(Base) {
    // Applications bind tighter than every operator, and an argument that
    // is not a single word is parenthesized.
    applied(written, parent) {
      return parent > 6 ? `(${written})` : written;
    }

    application(callee, values, parent) {
      const written = values.map((value) => this.expression(value, 8));
      if (this.structural.has(callee)) {
        written.unshift(
          this.structural.has(this.current) ? 'ut_struct' : 'ut_struct_zero'
        );
      }
      if (!written.length) {
        written.push('tt');
      }
      return this.applied(`${callee} ${written.join(' ')}`, parent);
    }

    type(type) {
      if (type === 'array<real>') {
        return 'list float';
      }
      return type === 'nat' ? 'nat' : super.type(type);
    }

    expression(expression, parent = 0) {
      switch (expression.kind) {
        case 'Number':
          return isReal(expression)
            ? this.floatLiteral(expression.value)
            : super.expression(expression, parent);
        case 'ToReal':
          return this.application(
            'real_of_integer',
            [expression.operand],
            parent
          );
        case 'Unary':
          return expression.operator === 'negate' && isReal(expression)
            ? this.application('PrimFloat.opp', [expression.operand], parent)
            : super.expression(expression, parent);
        case 'Call':
          return this.functionCall(expression, parent);
        default:
          return this.arrayExpression(expression, parent);
      }
    }

    floatLiteral(value) {
      const written = Object.is(value, -0) ? '-0' : realText(value);
      return written.startsWith('-')
        ? `(PrimFloat.opp (${written.slice(1)}%float))`
        : `(${written}%float)`;
    }

    // Rocq's && and || bind as tightly as + and *, and comparisons more
    // loosely, so an operand that is an operation keeps its parentheses.
    logical(expression, parent) {
      const operand = (part) =>
        part.kind === 'Binary'
          ? `(${this.expression(part)})`
          : this.expression(part);
      const written = `${operand(expression.left)} ${this.syntax.operators[expression.operator]} ${operand(expression.right)}`;
      return parent > 0 ? `(${written})` : written;
    }

    binary(expression, parent) {
      const { operator, left, right } = withRealOperands(
        expression,
        this.syntax
      );
      if (
        (operator === 'realDivide' || isReal(left) || isReal(right)) &&
        realOperations[operator]
      ) {
        return this.application(
          realOperations[operator],
          [left, right],
          parent
        );
      }
      if (['divide', 'remainder'].includes(operator)) {
        return this.application(
          operator === 'remainder' ? 'Z.rem' : 'Z.quot',
          [left, right],
          parent
        );
      }
      if (operator === 'and' || operator === 'or') {
        return this.logical(expression, parent);
      }
      if (operator === 'equal' && left.type === 'boolean') {
        return this.application('Bool.eqb', [left, right], parent);
      }
      if (operator === 'equal' && left.type === 'text') {
        return this.application('String.eqb', [left, right], parent);
      }
      if (operator === 'notEqual') {
        return this.applied(
          `negb (${this.binary({ ...expression, operator: 'equal' }, 0)})`,
          parent
        );
      }
      return this.integerComparison(expression, parent);
    }

    integerComparison(expression, parent) {
      const { operator, left, right } = expression;
      const spelled =
        comparisons[operator] ??
        (operator === 'equal' ? this.syntax.operators.equal : undefined);
      if (spelled) {
        const written = `${this.expression(left, 5)} ${spelled} ${this.expression(right, 5)}`;
        return parent > 0 ? `(${written})` : written;
      }
      return super.binary(expression, parent);
    }

    // "text " ++ show value: text joined with the shown values.
    interpolation(parts) {
      return parts
        .map((part) =>
          part.kind === 'Text'
            ? this.quote(part.value)
            : `show ${this.expression(part, 8)}`
        )
        .join(' ++ ');
    }
  };

const emitter = (Base) =>
  class RocqEmitter extends expressionEmitter(Base) {
    type(meta) {
      return meta === 'array<text>' ? 'list string' : super.type(meta);
    }

    expression(expression, parent = 0) {
      if (expression.kind === 'Interpolation') {
        const written = this.interpolation(expression.parts);
        return parent > 0 ? `(${written})` : written;
      }
      return super.expression(expression, parent);
    }

    procedure(item) {
      return !item.returnType || item.returnType === 'nothing';
    }

    signature(item, first, definition) {
      const parameters = this.structural.has(item.name)
        ? [{ name: 'ut_struct', type: 'nat' }, ...item.parameters]
        : item.parameters.length
          ? item.parameters
          : [{ name: 'no_arguments', type: 'nothing' }];
      const written = parameters
        .map(
          ({ name: parameter, type }) => `(${parameter} : ${this.type(type)})`
        )
        .join(' ');
      const opening = definition ? 'Definition' : first ? 'Fixpoint' : 'with';
      const struct = definition ? '' : ` {struct ${parameters[0].name}}`;
      const signature = `${opening} ${item.name} ${written}${struct}`;
      if (this.procedure(item)) {
        return `${signature} : Action unit unit := (`;
      }
      const result = this.type(item.returnType);
      return this.ioFunctions.has(item.name)
        ? `${signature} : Action (${result}) (${result}) := (`
        : `${signature} : ${result} := value (`;
    }

    // The statements of a function body; the last one ends the action.
    functionBody(body, ending) {
      this.depth += 1;
      this.statements(body.statements);
      if (!returns(body)) {
        this.line(ending);
      }
      this.depth -= 1;
    }

    functionDefinition(item) {
      this.comments(item, 'comments');
      const grouped = this.group?.includes(item);
      const first = !grouped || item === this.group[0];
      const definition = !grouped && standaloneCallable(item);
      this.variables = new Map(
        item.parameters.map(({ name, type }) => [name, type])
      );
      this.current = item.name;
      this.returnType = item.returnType;
      if (first && !definition) {
        this.line('#[bypass_check(guard)]');
      }
      this.line(this.signature(item, first, definition));
      this.functionBody(
        item.body,
        this.procedure(item) ? 'pure tt' : 'stop default'
      );
      const last = !grouped || item === this.group.at(-1);
      this.append(last ? ').' : ')');
    }

    // Functions up to the last one called before its definition are one
    // group; the functions after it stand on their own.
    program(program) {
      this.hostIo = hasHostIo(program);
      this.loopExits = [];
      walk(program, (part) => {
        this.hostIo ||= Boolean(breaksWhile(part));
      });
      this.ioFunctions = hostFunctions(program.functions);
      this.usedNames = new Set();
      this.inputCount = 0;
      if (this.hostIo) {
        walk(program, ({ name: identifier, variable }) => {
          this.usedNames.add(identifier);
          this.usedNames.add(variable);
        });
      }
      this.functions = new Map(
        program.functions.map((item) => [item.name, item])
      );
      this.variables = new Map();
      let real = false;
      walk(program, (item) => {
        real ||=
          isReal(item) ||
          realArray(item) ||
          item.returnType === 'real' ||
          item.parameters?.some(
            (parameter) => isReal(parameter) || realArray(parameter)
          ) ||
          item.operator === 'realDivide';
      });
      const called = laterCalls(program.functions).at(-1);
      if (called) {
        this.group = program.functions.slice(
          0,
          program.functions.indexOf(called) + 1
        );
      }
      this.structural = new Set(
        program.functions
          .filter(
            (item) =>
              item.parameters[0]?.type === 'real' &&
              (this.group?.includes(item) || !standaloneCallable(item))
          )
          .map((item) => item.name)
      );
      const hostLibrary = this.hostIo ? 'Load common_library_io.\n\n' : '';
      return `${this.syntax.header}\n${hostLibrary}${real ? `${rocqReals}\n\n` : ''}${super.program(program)}`;
    }

    main(program) {
      this.variables.clear();
      this.current = undefined;
      this.returnType = undefined;
      this.comments(program, 'mainComments');
      const argument = this.hostIo ? ' (_ : unit)' : '';
      this.line(`Definition main${argument} : Action unit unit := (`);
      this.functionBody(program.main, 'pure tt');
      this.append(').');
      this.line();
      this.line(
        this.hostIo
          ? 'Extraction "extracted.ml" main.'
          : 'Eval vm_compute in run main.'
      );
    }
  };

export const rocq = { parser, emitter };

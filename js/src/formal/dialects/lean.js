// Lean 4 pure functions use `Id.run do`. Procedures, main and functions
// that perform I/O directly or through calls use `IO`.
// Variables are `let` (or `let mut` when they change) with
// their type, a counting loop is `for i in (a : Int)...<b do`, and
// functions call each other by juxtaposition: `f a (b + 1)`. Integers are
// Int, so division and remainder truncate with Int.tdiv and Int.tmod, and
// an array index becomes a natural number with Int.toNat.

import { proofType, proofLambda } from './proof-callbacks.js';
import {
  block,
  laterCalls,
  name,
  node,
  number,
  walk,
} from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';
import { loopControlAction } from '../loop-control.js';
import { standardErrorOutput } from '../standard-error.js';
import { commentNode, defaultValues } from './shared.js';
import { librarySpellings } from '../../meta/ontology.js';
import { realValue } from '../numbers.js';
import { ioOperations } from '../../meta/io.js';
import { usedNames } from '../../meta/for-each.js';

// Words that end an application: `if f x then`, `for i in ... do`.
const keywords = new Set([
  'then',
  'else',
  'do',
  'in',
  'with',
  'if',
  'let',
  'mut',
  'return',
  'for',
  'while',
  'break',
  'continue',
  'fun',
  'def',
  'partial',
]);

// The meta types of Lean's type spellings.
const metaTypes = {
  Int: 'integer',
  Float: 'real',
  String: 'text',
  Bool: 'boolean',
  Unit: 'nothing',
  'IO Unit': 'nothing',
  'Array Int': 'array',
  'Array String': 'array<text>',
  'Array Float': 'array<real>',
};

// Marks `()`, the argument of a function without parameters.
const unitArgument = { kind: 'Unit' };

// Nat subtraction and division have different semantics from the shared
// integer operators. The Nat match reader accepts the portable subset.
const natOperators = new Set([
  'add',
  'multiply',
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
  'and',
  'or',
]);

function checkNatArm(value, line) {
  walk(value, (entry) => {
    if (
      (entry.kind === 'Binary' && !natOperators.has(entry.operator)) ||
      (entry.kind === 'Unary' && entry.operator === 'negate') ||
      (entry.kind === 'Number' &&
        (!Number.isSafeInteger(entry.value) || entry.value < 0))
    ) {
      throw new SyntaxError('Unsupported arithmetic in a Nat match arm', line);
    }
  });
}

// Statements of a do block.
const statementParser = (Base) =>
  class LeanStatementParser extends Base {
    statement() {
      if (this.is('let')) {
        return this.letStatement();
      }
      if (this.peek().type === 'name' && this.is(':=', 1)) {
        return this.assignment();
      }
      if (this.is('if')) {
        return this.ifStatement();
      }
      if (this.is('while')) {
        return this.whileStatement();
      }
      if (this.is('for')) {
        return this.forStatement();
      }
      const action = loopControlAction('lean', this.peek().value);
      if (action) {
        this.next();
        this.endStatement();
        return node('LoopControl', { action });
      }
      if (this.is('return')) {
        this.next();
        const value = this.isStatementEnd() ? undefined : this.expression();
        this.endStatement();
        return node('Return', { value });
      }
      if (this.isPrint()) {
        return this.printStatement();
      }
      // `pure ()` is an empty block.
      if (this.isPureUnit()) {
        this.position += 3;
        this.endStatement();
        return node('Statements', { statements: [] });
      }
      const expression = this.expression();
      this.endStatement();
      return node('Evaluate', { expression });
    }

    isPrint() {
      const start = this.is('_root_') && this.is('.', 1) ? 2 : 0;
      return (
        this.is('IO', start) &&
        this.is('.', start + 1) &&
        ['println', 'print', 'eprintln', 'eprint'].includes(
          this.peek(start + 2).value
        )
      );
    }

    isPureUnit() {
      return this.is('pure') && this.is('(', 1) && this.is(')', 2);
    }

    // Lean writes literal diagnostics with IO.eprintln and IO.eprint.
    printStatement() {
      if (this.is('_root_')) {
        this.position += 2;
      }
      const token = this.peek(2);
      const newline = token.value.endsWith('ln');
      const error = token.value.startsWith('e');
      this.position += 3;
      const value = this.atom();
      this.endStatement();
      if (error) {
        if (value.kind !== 'Text') {
          throw new SyntaxError(
            'Lean standard error requires literal text',
            token.line
          );
        }
        return standardErrorOutput(value.value, newline);
      }
      return node('Print', { value, newline });
    }

    // while c do <block>
    whileStatement() {
      this.next();
      const condition = this.expression();
      this.expect('do');
      return node('While', { condition, body: this.indentedBlock() });
    }

    isStatementEnd() {
      return ['newline', 'dedent', 'end'].includes(this.peek().type);
    }

    // let x : Int := v, let mut x : Int := v and let _ := f x.
    letStatement() {
      this.next();
      const mutable = Boolean(this.accept('mut'));
      const variable = this.expectName();
      const type = this.accept(':') ? this.typeUntil(':=') : undefined;
      this.expect(':=');
      const value = this.expression();
      this.endStatement();
      if (variable === '_') {
        return node('Evaluate', { expression: value });
      }
      return node('Declaration', { name: variable, type, value, mutable });
    }

    // x := v, and x := x.set! i v, which changes one element.
    assignment() {
      const variable = this.next().value;
      this.next();
      const value = this.expression();
      this.endStatement();
      if (value.kind === 'Call' && value.callee === `${variable}.set!`) {
        const [index, element] = value.arguments;
        return node('IndexAssignment', {
          name: variable,
          index,
          value: element,
        });
      }
      return node('Assignment', { name: variable, operator: '=', value });
    }

    // if c then <block> else if d then <block> else <block>
    ifStatement() {
      this.next();
      const condition = this.expression();
      this.expect('then');
      const then = this.indentedBlock();
      let otherwise;
      if (this.accept('else')) {
        otherwise = this.is('if') ? this.ifStatement() : this.indentedBlock();
      }
      return node('If', { condition, then, otherwise });
    }

    // for i in (a : Int)...<b do <block>
    forStatement() {
      this.next();
      const variable = this.expectName();
      this.expect('in');
      this.expect('(');
      const start = this.expression();
      this.expect(':');
      this.expectName();
      this.expect(')');
      this.expect('...<');
      const end = this.expression();
      this.expect('do');
      return node('CountingLoop', {
        variable,
        start,
        end,
        body: this.indentedBlock(),
      });
    }
  };

// Applications, literals, arrays and indexes.
const expressionParser = (Base) =>
  class LeanExpressionParser extends statementParser(Base) {
    // Whether the next token starts an argument of an application.
    startsAtom() {
      const token = this.peek();
      if (token.type === 'number' || token.type === 'text') {
        return true;
      }
      if (token.type === 'name') {
        return !keywords.has(token.value);
      }
      return this.is('(') || (this.is('#') && this.is('[', 1));
    }

    // f a b: a name applied to the atoms after it.
    postfix() {
      const head = this.atom();
      if (
        !['Name', 'Call', 'Invoke', 'Lambda'].includes(head.kind) ||
        !this.startsAtom()
      ) {
        return head;
      }
      const values = [];
      while (this.startsAtom()) {
        values.push(this.atom());
      }
      const args = values.filter((value) => value !== unitArgument);
      return head.kind === 'Name'
        ? this.application(head.name, args)
        : node('Invoke', { target: head, arguments: args });
    }

    // The library functions the emitter writes for meta operations.
    application(callee, values) {
      const [first, second] = values;
      switch (callee) {
        case '_root_.andM':
        case '_root_.orM':
          return node('Binary', {
            operator: callee === '_root_.andM' ? 'and' : 'or',
            left: first,
            right: second,
          });
        case 'Int.tdiv':
          return node('Binary', {
            operator: 'divide',
            left: first,
            right: second,
          });
        case 'Int.tmod':
          return node('Binary', {
            operator: 'remainder',
            left: first,
            right: second,
          });
        case 'Int.toNat':
          return first;
        case 'Int.ofNat':
          return first.kind === 'Name' && first.name.endsWith('.size')
            ? node('Length', { array: name(first.name.slice(0, -5)) })
            : first;
        case 'Array.replicate':
          return node('NewArray', { length: first, fill: second });
        default:
          return node('Call', { callee, arguments: values });
      }
    }

    // A literal, a parenthesized expression (perhaps with a type), an
    // array #[a, b], or a dotted name with an optional index a[i]!.
    atom() {
      if (this.accept('fun')) {
        return proofLambda(this);
      }
      if (this.accept('(')) {
        if (this.accept(')')) {
          return unitArgument;
        }
        this.accept('←');
        if (this.accept('do')) {
          this.expect('return');
        }
        const inner = this.expression();
        if (this.accept(':')) {
          this.typeUntil(')');
        }
        this.expect(')');
        return inner;
      }
      if (this.is('#') && this.is('[', 1)) {
        this.position += 2;
        return this.literal(']');
      }
      if (this.peek().type !== 'name') {
        return super.primary();
      }
      if (this.is('true') || this.is('false')) {
        return node('Boolean', { value: this.next().value === 'true' });
      }
      let written = this.next().value;
      while (this.is('.') && this.peek(1).type === 'name') {
        this.next();
        written += `.${this.next().value}`;
      }
      if (this.accept('[')) {
        const index = this.expression();
        this.expect(']');
        this.expect('!');
        return node('Index', { array: name(written), index });
      }
      return name(written);
    }
  };

const matchParser = (Base) =>
  class LeanMatchParser extends Base {
    // A definition can return an exhaustive match on a Nat parameter.
    natMatch(parameters) {
      const indented = this.matchNewlines();
      if (indented) {
        this.matchLayout('indent');
      }
      this.expect('match');
      const subject = this.expectName();
      if (
        !parameters.some(({ name, type }) => name === subject && type === 'Nat')
      ) {
        throw new SyntaxError(
          'Expected a Nat parameter in match',
          this.peek().line
        );
      }
      this.expect('with');
      this.matchNewlines();
      const indentedArms = this.peek().type === 'indent';
      if (indentedArms) {
        this.next();
      }

      const first = this.natArm(subject);
      const second = this.natArm(subject);
      if (first.zero === second.zero || this.is('|')) {
        throw new SyntaxError(
          'Expected just the zero and successor patterns',
          second.line
        );
      }
      if (indentedArms) {
        this.matchLayout('dedent');
      }
      if (indented) {
        this.matchLayout('dedent');
      }
      return block([
        node('If', {
          condition: node('Binary', {
            operator: 'equal',
            left: name(subject),
            right: number(0),
          }),
          then: first.zero ? first.body : second.body,
          otherwise: first.zero ? second.body : first.body,
        }),
      ]);
    }

    natArm(subject) {
      const statements = [];
      while (this.peek().type === 'comment') {
        statements.push(commentNode(this.next()));
        this.matchNewlines();
      }
      const line = this.expect('|').line;
      const predecessor = this.natPattern();
      this.expect('=>');
      const continued = this.matchNewlines();
      if (continued) {
        this.matchLayout('indent');
      }
      const value = this.expression();
      checkNatArm(value, line);
      if (predecessor !== undefined && predecessor !== '_') {
        statements.push(
          node('Declaration', {
            name: predecessor,
            type: 'integer',
            value: node('Binary', {
              operator: 'subtract',
              left: name(subject),
              right: number(1),
            }),
            mutable: false,
          })
        );
      }
      statements.push(node('Return', { value }));
      if (this.peek().type === 'comment' && this.peek().trailing) {
        statements.push(commentNode(this.next()));
      }
      if (!this.is('|')) {
        this.endStatement();
      }
      if (continued) {
        this.matchLayout('dedent');
      }
      return { zero: predecessor === undefined, body: block(statements), line };
    }

    natPattern() {
      if (this.peek().type === 'number' && this.peek().value === '0') {
        this.next();
        return undefined;
      }
      const qualified = this.accept('Nat');
      if (qualified ? this.expect('.') : this.accept('.')) {
        if (this.accept('zero')) {
          return undefined;
        }
        this.expect('succ');
        return this.expectName();
      }
      const predecessor = this.expectName();
      this.expect('+');
      const offset = this.next();
      if (offset.type !== 'number' || offset.value !== '1') {
        throw new SyntaxError('Expected a Nat successor pattern', offset.line);
      }
      return predecessor;
    }

    matchNewlines() {
      const present = this.peek().type === 'newline';
      while (this.peek().type === 'newline') {
        this.next();
      }
      return present;
    }

    matchLayout(type) {
      if (this.peek().type !== type) {
        throw new SyntaxError(
          `Expected ${type} in a Nat match`,
          this.peek().line
        );
      }
      this.next();
    }
  };

const parser = (Base) =>
  class LeanParser extends matchParser(expressionParser(Base)) {
    item() {
      const token = this.peek();
      if (token.type === 'comment') {
        this.next();
        return commentNode(token);
      }
      if (this.is('import')) {
        this.next();
        const words = [];
        while (this.peek().type === 'name' || this.is('.')) {
          words.push(this.next().value);
        }
        return node('Import', { text: `import ${words.join('')}` });
      }
      // `mutual ... end` only lets functions call each other.
      if (this.is('mutual') || this.is('end')) {
        this.next();
        return node('Statements', { statements: [] });
      }
      if (this.is('partial') || this.is('def')) {
        return this.definition();
      }
      return this.statement();
    }

    // The words of a type up to the symbol that ends it.
    typeUntil(stop) {
      return proofType(
        this,
        stop,
        '→',
        (spelled) => metaTypes[spelled] ?? spelled
      );
    }

    // partial def name (a : Int) (b : Int) : Int := Id.run do <block>
    definition() {
      this.accept('partial');
      this.expect('def');
      const functionName = this.expectName();
      const parameters = [];
      while (this.accept('(')) {
        const parameter = this.expectName();
        this.expect(':');
        const type = this.typeUntil(')');
        this.expect(')');
        // (_ : Unit) stands for no parameters.
        if (parameter !== '_') {
          parameters.push({ name: parameter, type });
        }
      }
      this.expect(':');
      const io = this.is('IO');
      const spelled = this.typeUntil(':=');
      const inner = /^IO (?:\( (.*) \)|(.*))$/u.exec(spelled);
      const returns = inner && (inner[1] ?? inner[2]);
      let returnType = (returns && (metaTypes[returns] ?? returns)) || spelled;
      this.expect(':=');
      const identity = this.accept('Id');
      if (identity) {
        this.expect('.');
        this.expect('run');
      }
      const natMatch = !identity && !io && !this.is('do');
      const body = this.definitionBody(parameters, identity, io, returnType);
      if (natMatch && returnType === 'Nat') {
        returnType = 'integer';
      }
      return node('Function', {
        name: functionName,
        parameters,
        returnType,
        body,
      });
    }

    definitionBody(parameters, identity, io, returnType) {
      if (!identity && io && returnType === 'nothing') {
        if (this.isPrint()) {
          return block([this.printStatement()]);
        }
        if (this.isPureUnit()) {
          this.statement();
          return block();
        }
      }
      return identity || io || this.is('do')
        ? this.doDefinition()
        : this.natDefinition(parameters);
    }

    doDefinition() {
      this.expect('do');
      const body = this.indentedBlock();
      // `return default` fills in a do block that does not return.
      const last = body.statements.at(-1);
      if (last?.kind === 'Return' && last.value?.name === 'default') {
        body.statements.pop();
      }
      return body;
    }

    natDefinition(parameters) {
      const body = this.natMatch(parameters);
      for (const parameter of parameters) {
        if (parameter.type === 'Nat') {
          parameter.type = 'integer';
        }
      }
      return body;
    }

    // The statements indented below the line that opens a block.
    indentedBlock() {
      while (this.peek().type === 'newline') {
        this.next();
      }
      if (this.next().type !== 'indent') {
        throw new SyntaxError('Expected an indented block', this.peek().line);
      }
      const statements = this.items(
        () => this.peek().type === 'dedent' || this.peek().type === 'end'
      );
      this.next();
      return node('Block', { statements });
    }
  };

// Statements of a do block.
const statementEmitter = (Base) =>
  class LeanStatementEmitter extends Base {
    constructor(syntax) {
      super(syntax);
      this.unit = '  ';
    }

    indented(block) {
      this.depth += 1;
      this.body(block);
      this.depth -= 1;
    }

    errorOutput({ value, newline }) {
      if (value.kind !== 'Text') {
        throw new Error('Lean standard error requires literal text');
      }
      const method = newline ? 'eprintln' : 'eprint';
      return this.line(`_root_.IO.${method} ${this.expression(value)}`);
    }

    statement(statement) {
      switch (statement.kind) {
        case 'Print':
          return this.line(
            `IO.${statement.newline ? 'println' : 'print'} ${this.printed(statement.value, 8)}`
          );
        case 'PrintError':
          return this.errorOutput(statement);
        case 'Evaluate': {
          // A value nobody reads is bound to _.
          const { expression } = statement;
          const written = this.expression(expression);
          return this.line(
            expression.type && expression.type !== 'nothing'
              ? `let _ := ${written}`
              : written
          );
        }
        case 'Return':
          return this.line(
            statement.value
              ? `return ${this.expression(statement.value)}`
              : 'return'
          );
        case 'Declaration':
          return this.line(this.declaration(statement));
        case 'Assignment':
          return this.line(
            `${statement.name} := ${this.expression(statement.value)}`
          );
        case 'IndexAssignment': {
          const { name: array, index, value, type } = statement;
          return this.line(
            `${array} := ${array}.set! ${this.natural(index, 8)} ${this.expression(realValue(value, type, this.syntax), 8)}`
          );
        }
        case 'If':
          return this.ifStatement(statement);
        case 'While':
          this.line(`while ${this.expression(statement.condition)} do`);
          return this.indented(statement.body);
        case 'CountingLoop': {
          const { variable, start, end, body } = statement;
          this.line(
            `for ${variable} in (${this.expression(start)} : Int)...<${this.expression(end)} do`
          );
          return this.indented(body);
        }
        default:
          return super.statement(statement);
      }
    }

    // A variable that changes, or whose elements change, is `let mut`.
    declaration(statement) {
      const { name: variable, value } = statement;
      const type = statement.type ?? 'integer';
      const initial = value ?? defaultValues[type] ?? defaultValues.integer;
      const changes = statement.mutable || statement.elementsAssigned;
      const written = this.expression(realValue(initial, type, this.syntax));
      return `let ${changes ? 'mut ' : ''}${variable} : ${this.type(type)} := ${written}`;
    }

    ifStatement({ condition, then, otherwise }) {
      this.line(`if ${this.expression(condition)} then`);
      this.indented(then);
      let rest = otherwise;
      while (rest?.kind === 'If') {
        this.line(`else if ${this.expression(rest.condition)} then`);
        this.indented(rest.then);
        rest = rest.otherwise;
      }
      if (rest?.statements.length) {
        this.line('else');
        this.indented(rest);
      }
    }
  };

function alwaysReturns(item) {
  if (item?.kind === 'Block') {
    return alwaysReturns(item.statements.at(-1));
  }
  return (
    item?.kind === 'Return' ||
    (item?.kind === 'If' &&
      alwaysReturns(item.then) &&
      alwaysReturns(item.otherwise))
  );
}

function effectfulCall(writer, expression, parent) {
  const lift =
    (expression.kind === 'CollectionCall' ||
      writer.ioFunctions?.has(expression.callee)) &&
    expression.type &&
    expression.type !== 'nothing';
  const written = writer.application(
    expression.callee,
    expression.arguments,
    lift ? 0 : parent
  );
  return lift ? `(← ${written})` : written;
}

function usesIo(expression, effects) {
  let found = false;
  walk(expression, (current) => {
    found ||=
      ioOperations.has(current.kind) ||
      current.kind === 'ProcessArguments' ||
      ['Print', 'PrintError', 'RandomBelow', 'ReadByte', 'WriteByte'].includes(
        current.kind
      ) ||
      current.kind === 'CollectionCall' ||
      (current.kind === 'Call' && effects?.has(current.callee));
  });
  return found;
}

function effectfulFunctions(functions) {
  const effects = new Set();
  let count;
  do {
    count = effects.size;
    for (const item of functions) {
      if (!effects.has(item.name) && usesIo(item.body, effects)) {
        effects.add(item.name);
      }
    }
  } while (effects.size > count);
  return effects;
}

function entryArgumentName(main) {
  const used = usedNames(main);
  let args = 'utArguments';
  while (used.has(args)) {
    args += '_';
  }
  return args;
}

function ioApplication(writer, expression) {
  if (
    !ioOperations.has(expression.kind) &&
    expression.kind !== 'ProcessArguments'
  ) {
    return undefined;
  }
  const values =
    expression.kind === 'ProcessArguments'
      ? [node('Boolean', { value: expression.includeProgram })]
      : expression.arguments;
  const written = writer.application(expression.callee, values, 0);
  return ioOperations.get(expression.kind)?.result === 'nothing'
    ? written
    : `(← ${written})`;
}

function realPower(writer, expression, parent) {
  const [callee] = librarySpellings('library-power', 'call', 'lean');
  const values = [expression.left, expression.right].map((operand) =>
    operand.type === 'integer'
      ? node('ToReal', { operand, type: 'real' })
      : operand
  );
  return writer.application(callee, values, parent);
}

const emitter = (Base) =>
  class LeanEmitter extends statementEmitter(Base) {
    // An array index is a natural number.
    natural(index, parent) {
      if (index.kind === 'Number' && index.value >= 0) {
        return String(index.value);
      }
      const written = `Int.toNat ${this.expression(index, 8)}`;
      return parent > 6 ? `(${written})` : written;
    }

    // Applications bind tighter than every operator, but not than `!` and
    // `-`, and an argument that is not a single word is parenthesized.
    applied(written, parent) {
      return parent > 6 ? `(${written})` : written;
    }

    application(callee, values, parent) {
      const written = values.length
        ? values.map((value) => this.expression(value, 8)).join(' ')
        : '()';
      return this.applied(`${callee} ${written}`, parent);
    }

    type(meta) {
      return meta === 'array<text>' ? 'Array String' : super.type(meta);
    }

    expression(expression, parent = 0) {
      if (
        expression.kind === 'Binary' &&
        expression.operator === 'power' &&
        expression.type === 'real'
      ) {
        return realPower(this, expression, parent);
      }
      const effect = ioApplication(this, expression);
      if (effect) {
        return effect;
      }
      switch (expression.kind) {
        case 'CollectionCall':
        case 'Call': {
          return effectfulCall(this, expression, parent);
        }
        case 'ArrayLiteral':
          return `#[${expression.elements.map((element) => this.expression(realValue(element, expression.type === 'array<real>' ? 'real' : undefined, this.syntax))).join(', ')}]`;
        case 'NewArray':
          return this.applied(
            `Array.replicate ${this.natural(expression.length, 8)} ${this.expression(realValue(expression.fill, expression.type === 'array<real>' ? 'real' : undefined, this.syntax), 8)}`,
            parent
          );
        case 'Index':
          return `${expression.array.name}[${this.natural(expression.index, 0)}]!`;
        case 'Length':
          return this.applied(
            `Int.ofNat ${expression.array.name}.size`,
            parent
          );
        default:
          return super.expression(expression, parent);
      }
    }

    binary(expression, parent) {
      const { operator, left, right } = expression;
      if (
        (operator === 'and' || operator === 'or') &&
        usesIo(right, this.ioFunctions)
      ) {
        // Keep both lifts inside their actions and coerce propositions to Bool.
        const action = operator === 'and' ? 'andM' : 'orM';
        return `(← _root_.${action} (do return (${this.expression(left)} : Bool)) (do return (${this.expression(right)} : Bool)))`;
      }
      const spelled = { divide: 'Int.tdiv', remainder: 'Int.tmod' }[operator];
      if (!spelled) {
        return super.binary(expression, parent);
      }
      return this.application(spelled, [left, right], parent);
    }

    // Polymorphic output otherwise defaults literal arithmetic to Nat,
    // where subtraction stops at zero.
    printed(part, parent = 0) {
      if (part.kind === 'Binary' && part.type === 'integer') {
        return `(${this.expression(part)} : Int)`;
      }
      return super.printed(part, parent);
    }

    // s!"text {value}": a brace in the text is escaped.
    interpolation(parts) {
      const written = parts
        .map((part) =>
          part.kind === 'Text'
            ? this.escape(part.value, { format: 'escaped-braces' })
            : `{${this.printed(part)}}`
        )
        .join('');
      return `s!"${written}"`;
    }

    signature(item) {
      const parameters = item.parameters.length
        ? item.parameters
            .map(
              ({ name: parameter, type }) =>
                `(${parameter} : ${this.type(type)})`
            )
            .join(' ')
        : '(_ : Unit)';
      if (this.procedure(item)) {
        return `partial def ${item.name} ${parameters} : IO Unit := do`;
      }
      const result = this.type(item.returnType);
      return this.ioFunctions?.has(item.name)
        ? `partial def ${item.name} ${parameters} : IO ${result.includes(' ') ? `(${result})` : result} := do`
        : `partial def ${item.name} ${parameters} : ${result} := Id.run do`;
    }

    procedure(item) {
      return !item.returnType || item.returnType === 'nothing';
    }

    functionDefinition(item) {
      this.comments(item, 'comments');
      this.line(this.signature(item));
      this.indented(item.body);
      if (!this.procedure(item) && !alwaysReturns(item.body)) {
        this.depth += 1;
        this.line('return default');
        this.depth -= 1;
      }
    }

    program(program) {
      const mutual = laterCalls(program.functions).length > 0;
      this.ioFunctions = effectfulFunctions(program.functions);
      walk(program, (current) => {
        if (current.kind === 'ProcessArguments') {
          this.processArguments = true;
        }
      });
      return super.program(
        mutual ? { ...program, mutualGroup: true } : program
      );
    }

    main(program) {
      if (program.mutualGroup) {
        // The group opens above the first function and its comments and
        // closes after the last function, before the blank line.
        this.lines.unshift('mutual');
        this.lines.splice(this.lines.length - 1, 0, 'end');
      }
      this.comments(program, 'mainComments');
      const args = entryArgumentName(program.main);
      const result = program.main.returnType === 'integer' ? 'UInt32' : 'Unit';
      this.line(
        this.processArguments
          ? `def main (${args} : List String) : IO ${result} := do`
          : `def main : IO ${result} := do`
      );
      if (this.processArguments) {
        this.depth += 1;
        this.line(`CommonLibrary.setProcessArguments ${args}`);
        this.depth -= 1;
      }
      this.indented(program.main);
    }
  };

export const lean = { parser, emitter };

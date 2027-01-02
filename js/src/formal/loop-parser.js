// How the shared parser reads loops: while loops, C-style, numeric and range
// for loops, and Ruby's (first..last).each blocks. Counting loops become
// CountingLoop nodes; every other C-style loop becomes a while loop.

import { stableLoopBound, updateBeforeContinue } from '../meta/loop-control.js';
import { checkContinueBeforeUpdate } from './loop-control.js';
import { SyntaxError, tokenize } from './lexer.js';
import { neutralName, reservedWords } from './names.js';
import { add, block, name, node, number } from '../meta/tree.js';
import {
  emptyRRange,
  isIntegerLiteral,
  juliaRangeError,
  isRustStride,
  kotlinRangeBound,
  kotlinRangeError,
  literalRangeBound,
  luaRangeBound,
  luaRangeError,
  rDynamicRange,
  rRangeBound,
  rRangeError,
  rubyRangeError,
  rustRangeError,
  scalaRangeEnd,
  scalaRangeError,
  groovyDynamicRange,
  swiftDynamicRange,
  swiftRangeError,
} from './stepped-range.js';

const rPrefix = ['base', '::', 'seq', '.', 'int', '('];
const rEmptyGuard = ['if', '(', 'FALSE', ')'];

function loopRange(parser, array) {
  const conversion = ['base', '::', 'as', '.', 'double', '('];
  if (
    parser.syntax.id !== 'r' ||
    !conversion.every((part, i) => parser.is(part, i))
  ) {
    return parser.rangeExpression(array);
  }
  parser.position += conversion.length;
  const range = parser.rangeExpression(array);
  if (range.array) {
    throw new SyntaxError('Expected an R integer range', parser.peek().line);
  }
  parser.expect(')');
  return range;
}

function rSequenceGuard(parser) {
  if (parser.syntax.id !== 'r') {
    return undefined;
  }
  const matches = (tokens, offset = 0) =>
    tokens.every((token, index) => parser.is(token, offset + index));
  if (matches(rPrefix)) {
    return false;
  }
  return matches(rEmptyGuard) && matches(rPrefix, rEmptyGuard.length)
    ? true
    : undefined;
}

function rSteppedRange(parser, guarded) {
  parser.position += rPrefix.length + (guarded ? rEmptyGuard.length : 0);
  const start = parser.expression();
  parser.expect(',');
  const last = parser.expression();
  parser.expect(',');
  if (parser.accept('by')) {
    parser.expect('=');
  }
  const step = parser.expression();
  parser.expect(')');
  if (guarded) {
    for (const token of ['else', 'base', '::', 'integer', '(', ')']) {
      parser.expect(token);
    }
  }
  const end = rRangeBound(start, last, step, true);
  if (
    end === undefined ||
    guarded !== emptyRRange(start.value, last.value, step.value)
  ) {
    throw new SyntaxError(rRangeError, parser.peek().line);
  }
  return { start, end: number(end), step };
}

function rustStepDirection(parser) {
  if (parser.syntax.id !== 'rust') {
    return undefined;
  }
  const receiver = parser.closingParenthesis(0);
  if (receiver === undefined || !parser.is('.', receiver + 1)) {
    return undefined;
  }
  if (parser.is('step_by', receiver + 2)) {
    return 1;
  }
  return ['rev', '(', ')'].every((value, i) =>
    parser.is(value, receiver + 2 + i)
  )
    ? -1
    : undefined;
}

function rustRangeLiteral(parser, suffix) {
  const sign = parser.accept('-') ? -1 : 1;
  const token = parser.next();
  const value = Number(token.value) * sign;
  if (
    token.type !== 'number' ||
    !/^\d+$/.test(token.value) ||
    (token.rustSuffix && token.rustSuffix !== suffix) ||
    !Number.isSafeInteger(value)
  ) {
    throw new SyntaxError(rustRangeError, token.line);
  }
  return value;
}

function rustSteppedRange(parser, direction) {
  parser.expect('(');
  const first = rustRangeLiteral(parser, 'i64');
  const inclusive = Boolean(parser.accept('..='));
  if (!inclusive) {
    parser.expect('..');
  }
  const last = rustRangeLiteral(parser, 'i64');
  parser.expect(')');
  if (direction < 0) {
    for (const token of ['.', 'rev', '(', ')']) {
      parser.expect(token);
    }
  }
  let magnitude = number(1);
  if (direction > 0 || parser.is('.')) {
    for (const token of ['.', 'step_by', '(']) {
      parser.expect(token);
    }
    magnitude = number(rustRangeLiteral(parser, 'usize'));
    parser.expect(')');
  }
  const start = direction > 0 ? first : last - Number(!inclusive);
  const end = direction > 0 ? last + Number(inclusive) : first - 1;
  if (!isRustStride(magnitude) || ![start, end].every(Number.isSafeInteger)) {
    throw new SyntaxError(rustRangeError, parser.peek().line);
  }
  return {
    start: number(start),
    end: number(end),
    step: number(direction * magnitude.value),
  };
}

function juliaSteppedRange(parser, start, step) {
  const bound = literalRangeBound(start, parser.additive(), step, 1);
  if (bound === undefined) {
    throw new SyntaxError(juliaRangeError, parser.peek().line);
  }
  return { start, end: number(bound), step };
}

const nimCountdownPrefix = ['system', '.', 'countdown', '('];

function nimCountdown(parser) {
  for (const token of nimCountdownPrefix) {
    parser.expect(token);
  }
  const start = parser.expression();
  parser.expect(',');
  const last = parser.expression();
  const stride = parser.accept(',') ? parser.expression() : number(1);
  parser.expect(')');
  if (!isIntegerLiteral(stride) || stride.value <= 0) {
    throw new SyntaxError(
      'Nim countdown requires a positive literal integer stride',
      parser.peek().line
    );
  }
  const step = number(-stride.value);
  const end = literalRangeBound(start, last, step, 1);
  if (end === undefined) {
    throw new SyntaxError(
      'Nim countdown requires a safe literal range',
      parser.peek().line
    );
  }
  return { start, end: number(end), step };
}

function dynamicRangePrefix(parser) {
  if (!parser.is('(')) {
    return;
  }
  if (parser.syntax.id === 'r' && parser.is('function', 1)) {
    return rDynamicRange;
  }
  if (parser.is('{', 1)) {
    return { swift: swiftDynamicRange, groovy: groovyDynamicRange }[
      parser.syntax.id
    ];
  }
}

function dynamicRange(parser) {
  const prefix = dynamicRangePrefix(parser);
  if (prefix) {
    const pattern = tokenize(`${prefix}(`, parser.syntax).filter(
      ({ type }) => !['newline', 'end'].includes(type)
    );
    if (
      pattern.every(
        ({ type, value }, i) =>
          parser.peek(i).type === type && parser.peek(i).value === value
      )
    ) {
      parser.position += pattern.length;
      if (prefix === groovyDynamicRange) {
        parser.expect('[');
      }
      const start = parser.expression();
      parser.expect(',');
      const end = parser.expression();
      if (prefix === groovyDynamicRange) {
        parser.expect(']');
      }
      parser.expect(')');
      return { start, end };
    }
  }
}

function isSwiftStride(parser) {
  return (
    parser.syntax.id === 'swift' &&
    parser.syntax.version !== '1' &&
    parser.is('Swift') &&
    parser.is('.', 1) &&
    parser.is('stride', 2)
  );
}

function swiftStride(parser) {
  for (const token of ['Swift', '.', 'stride', '(', 'from', ':']) {
    parser.expect(token);
  }
  const start = parser.expression();
  parser.expect(',');
  const inclusive = parser.accept('through');
  if (!inclusive) {
    parser.expect('to');
  }
  parser.expect(':');
  const last = parser.expression();
  for (const token of [',', 'by', ':']) {
    parser.expect(token);
  }
  const step = parser.expression();
  parser.expect(')');
  const end = literalRangeBound(start, last, step, inclusive ? 1 : 0);
  if (end === undefined) {
    throw new SyntaxError(swiftRangeError, parser.peek().line);
  }
  return { start, end: number(end), step };
}

function rubySteppedRange(parser) {
  const start = parser.additive();
  const operator = parser.peek().value;
  const range = operator === '..' || operator === '...';
  let bound;
  if (range) {
    parser.next();
    bound = parser.additive();
  }
  for (const token of [')', '.', 'step', '(']) {
    parser.expect(token);
  }
  if (!range) {
    bound = parser.expression();
    parser.expect(',');
  }
  const step = parser.expression();
  parser.expect(')');
  const end = literalRangeBound(start, bound, step, operator === '...' ? 0 : 1);
  if (end === undefined || (range && step.value < 0)) {
    throw new SyntaxError(rubyRangeError, parser.peek().line);
  }
  return { start, end: number(end), step };
}

export function rubyLoopMethod(parser) {
  if ((parser.syntax.family ?? parser.syntax.id) !== 'ruby') {
    return undefined;
  }
  const receiver = parser.closingParenthesis(0);
  if (receiver === undefined || !parser.is('.', receiver + 1)) {
    return undefined;
  }
  if (parser.is('each', receiver + 2)) {
    return 'each';
  }
  if (parser.is('step', receiver + 2)) {
    const argumentsEnd = parser.closingParenthesis(receiver + 3);
    if (argumentsEnd !== undefined && parser.is('do', argumentsEnd + 1)) {
      return 'step';
    }
  }
  return undefined;
}

function kotlinProgression(parser, start, operator, last) {
  if (!['..', '..<', 'until', 'downTo'].includes(operator)) {
    return undefined;
  }
  const descending = operator === 'downTo';
  const stride = parser.accept('step') ? parser.additive() : undefined;
  if (!stride && !descending) {
    return undefined;
  }
  const magnitude = stride ?? number(1);
  const limit = kotlinRangeBound(start, last, magnitude);
  if (limit === undefined || magnitude.value < 0) {
    throw new SyntaxError(kotlinRangeError, parser.peek().line);
  }
  const exclusive = operator === 'until' || operator === '..<';
  const direction = descending ? -1 : 1;
  return {
    start,
    end: number(limit + (exclusive ? 0 : direction)),
    step: number(direction * magnitude.value),
  };
}

function explicitProgression(parser, start, operator, last) {
  if (parser.syntax.id === 'kotlin') {
    return kotlinProgression(parser, start, operator, last);
  }
  if (operator === ':' && parser.syntax.id === 'julia' && parser.accept(':')) {
    return juliaSteppedRange(parser, start, last);
  }
  if (
    parser.syntax.id === 'scala' &&
    ['to', 'until'].includes(operator) &&
    parser.accept('by')
  ) {
    const step = parser.additive();
    const end = scalaRangeEnd(start, last, step, operator === 'to');
    if (end === undefined) {
      throw new SyntaxError(scalaRangeError, parser.peek().line);
    }
    return { start, end: number(end), step };
  }
  return undefined;
}

function rangeCall(parser) {
  parser.expect('(');
  const first = parser.expression();
  if (parser.syntax.id === 'python') {
    const rest = [];
    while (rest.length < 2 && parser.accept(',') && !parser.is(')')) {
      rest.push(parser.expression());
    }
    if (rest.length === 2) {
      parser.accept(',');
    }
    parser.expect(')');
    const [end, step] = rest;
    return end
      ? { start: first, end, ...(step && { step }) }
      : { start: number(0), end: first };
  }
  const second = parser.accept(',') ? parser.expression() : undefined;
  parser.expect(')');
  return second
    ? { start: first, end: second }
    : { start: number(0), end: first };
}

// The words and symbols that stand between the loop variable and what it
// loops over in the for-each templates of languages.js, such as `of`, `in`,
// `:` and `<-`.
const forEachOpener = (syntax) =>
  /\{variable\}\s*([^\s{]+)\s*\{array/.exec(syntax.forEach ?? '')?.[1];

// The words that declare a loop variable, or give its type, before it.
function skipDeclarators(parser) {
  while (
    parser.peek().type === 'name' &&
    parser.peek(1).type === 'name' &&
    !['in', 'of', 'as'].includes(parser.peek(1).value)
  ) {
    parser.next();
  }
  if (
    parser.syntax.id === 'cpp' &&
    parser.is('std') &&
    parser.is('::', 1) &&
    ['int64_t', 'string'].includes(parser.peek(2).value) &&
    parser.peek(3).type === 'name' &&
    parser.is(':', 4)
  ) {
    parser.position += 3;
  }
}

// Increment and decrement statements, as the compound assignment they mean.
export const stepOperators = { '++': '+=', '--': '-=' };
export const assignmentSymbols = [
  '=',
  '+=',
  '-=',
  '*=',
  '/=',
  '//=',
  '%=',
  '++',
  '--',
];

const unitStep = (update, variable) =>
  update.name === variable &&
  update.operator === '+=' &&
  isIntegerLiteral(update.value) &&
  update.value.value === 1;

const countingCondition = (initial, condition) =>
  ['Declaration', 'Assignment'].includes(initial.kind) &&
  initial.type !== 'real' &&
  initial.value?.type !== 'real' &&
  condition.kind === 'Binary' &&
  condition.right.type !== 'real' &&
  ['less', 'lessOrEqual'].includes(condition.operator) &&
  condition.left.kind === 'Name' &&
  condition.left.name === initial.name;

// A unit step with a stable upper bound is a counting loop. Every other C-style loop
// becomes its initial assignment followed by a while loop that ends with
// the update.
export function countingLoop(initial, condition, update, body, scoped = true) {
  const variable = initial.name;
  const counting =
    scoped &&
    countingCondition(initial, condition) &&
    unitStep(update, variable) &&
    stableLoopBound(variable, condition.right, body.statements);
  if (counting) {
    const end =
      condition.operator === 'less'
        ? condition.right
        : add(condition.right, number(1));
    return node('CountingLoop', {
      variable,
      start: initial.value,
      end,
      body,
      ...(condition.operator === 'lessOrEqual' && { inclusive: true }),
    });
  }
  checkContinueBeforeUpdate(body);
  const start =
    initial.kind === 'Declaration'
      ? node('Assignment', {
          name: initial.name,
          operator: '=',
          value: initial.value,
        })
      : initial;
  const step = node('Assignment', update);
  updateBeforeContinue(body, () => node('Assignment', update));
  const statements = [...body.statements];
  if (statements.at(-1)?.kind !== 'LoopControl') {
    statements.push(step);
  }
  const loop = node('While', { condition, body: block(statements) });
  const setup = start.kind === 'Statements' ? start.statements : [start];
  return node('Statements', { statements: [...setup, loop] });
}

export function isInfiniteLoop(parser, word) {
  return (
    (word === 'loop' &&
      (parser.syntax.family ?? parser.syntax.id) === 'rust') ||
    (word === 'for' &&
      ['go', 'kova'].includes(parser.syntax.id) &&
      parser.is('{', 1))
  );
}

// JavaScript and TypeScript allow one statement in place of a block.
export function controlBody(parser) {
  // Turning a native branch value into an explicit return splits the
  // function's AnTT postcondition into different goals for each branch.
  if (parser.syntax.preserveBorrows) {
    return parser.rattleValueBranch();
  }
  if (!['javascript', 'typescript'].includes(parser.syntax.id)) {
    return parser.block();
  }
  const statements = [];
  while (parser.peek().type === 'newline' || parser.peek().type === 'comment') {
    if (parser.peek().type === 'comment') {
      statements.push(parser.item());
    } else {
      parser.next();
    }
  }
  if (parser.is('{')) {
    return block([...statements, ...parser.block().statements]);
  }
  if (parser.is('let') || parser.is('const')) {
    throw new SyntaxError(
      'A lexical declaration requires a block',
      parser.peek().line
    );
  }
  if (!parser.accept(';')) {
    const body = parser.statement();
    statements.push(...(body.kind === 'Statements' ? body.statements : [body]));
  }
  return block(statements);
}

// Word boundaries disappear in camel case before digits (x_1 becomes x1).
const bindingKey = (value) => neutralName(value).replaceAll('-', '');

export function privateBindingName(parser, prefix, position) {
  const names = (parser.bindingSourceNames ??= new Set(
    parser.tokens
      .filter((token) => token.type === 'name')
      .map((token) => bindingKey(token.value))
  ));
  let candidate = `${prefix}${position}`;
  for (let suffix = 1; names.has(bindingKey(candidate)); suffix += 1) {
    candidate = `${prefix}${position}Guard${suffix}`;
  }
  return candidate;
}

function dForRange(parser, iterator, start, inferred, firstToken) {
  const end = parser.expression();
  if (
    !inferred ||
    iterator.kind !== 'Name' ||
    literalRangeBound(start, end, number(1), 0) === undefined ||
    [start.value, end.value].some(
      (bound) => bound < -2147483648 || bound > 2147483647
    )
  ) {
    throw new SyntaxError(
      'D foreach ranges require an inferred value binding and literal signed 32-bit bounds',
      parser.peek().line
    );
  }
  parser.expect(')');
  const { statements } = parser.block();
  // The loop variable is a fresh value copy, separate from the cursor.
  const variable = privateBindingName(parser, 'utDRange', firstToken);
  const copy = node('Declaration', {
    name: iterator.name,
    value: name(variable),
    mutable: true,
  });
  return node('CountingLoop', {
    variable,
    start,
    end,
    body: block([copy, ...statements]),
  });
}

export function doWhileStatement(parser) {
  // The private flag skips the first condition evaluation. Clear it
  // before the body, so every path back to the condition tests it.
  const firstToken = parser.position;
  parser.next();
  const { statements } = controlBody(parser);
  while (['comment', 'newline'].includes(parser.peek().type)) {
    if (parser.peek().type === 'comment') {
      statements.push(parser.item());
    } else {
      parser.next();
    }
  }
  parser.expect('while');
  parser.expect('(');
  const condition = parser.expression();
  parser.expect(')');
  if (['javascript', 'typescript'].includes(parser.syntax.id)) {
    parser.accept(';');
  } else {
    parser.expect(';');
  }

  const flag = privateBindingName(parser, 'utDoFirst', firstToken);
  const initialize = node('Declaration', {
    name: flag,
    value: number(1),
    mutable: true,
  });
  const clear = node('Assignment', {
    name: flag,
    operator: '=',
    value: number(0),
  });
  const loop = node('While', {
    condition: node('Binary', {
      operator: 'or',
      left: node('Binary', {
        operator: 'notEqual',
        left: name(flag),
        right: number(0),
      }),
      right: condition,
    }),
    body: block([clear, ...statements]),
  });
  return node('Statements', { statements: [initialize, loop] });
}

function parenthesizedHeader(parser) {
  return (
    parser.syntax.id !== 'go' &&
    parser.is('(') &&
    (parser.syntax.id === 'kotlin' || parser.syntax.blocks === 'braces')
  );
}

function isKovaCondition(parser) {
  return parser.syntax.id === 'kova' && !parser.is('in', 1);
}

// While loops and for loops; the ranges they count over are read below.
const withLoopStatements = (Base) =>
  class extends Base {
    whileStatement() {
      this.next();
      const condition = this.condition();
      const body = controlBody(this);
      this.closeKeywordBlock();
      return node('While', { condition, body });
    }

    forStatement() {
      this.next();
      if (isKovaCondition(this)) {
        const condition = this.expression();
        return node('While', { condition, body: this.block() });
      }
      const parenthesized = parenthesizedHeader(this);
      if (parenthesized) {
        this.expect('(');
      }
      // C family: for (init; condition; update)
      if (this.hasForSeparators(parenthesized)) {
        // A reassignment or var can remain live after a JS loop. Let
        // the usual liveness check raise the resulting while if safe.
        const scoped =
          this.syntax.version === 'es5' ||
          !['javascript', 'typescript'].includes(this.syntax.id) ||
          this.is('let');
        const initial = this.statement();
        const condition = this.expression();
        this.expect(';');
        const update = this.forUpdate(this.syntax.id !== 'go');
        if (parenthesized) {
          this.expect(')');
        }
        const body = controlBody(this);
        return countingLoop(initial, condition, update, body, scoped);
      }
      if (this.syntax.id === 'go') {
        return this.goFor();
      }
      // The loop variable may follow a declaration or a type: for my $i
      // (...), for (const x of ...), for (int x : ...)
      skipDeclarators(this);
      if ((this.syntax.family ?? this.syntax.id) === 'rust') {
        this.accept('&');
      }
      if (['python', 'lua'].includes(this.syntax.id) && this.is(',', 1)) {
        return this.syntax.id === 'python'
          ? pythonEnumerate(this)
          : this.luaForEach();
      }
      const variable = this.expectName();
      return this.syntax.id === 'lua'
        ? this.numericFor(variable)
        : this.rangeFor(variable, parenthesized);
    }

    // Go: for condition { ... }, for i := range n, for _, x := range a
    goFor() {
      if (this.is(',', 1)) {
        this.next();
        this.next();
        const variable = this.expectName();
        this.expect(':=');
        this.expect('range');
        const array = this.expression();
        return node('ForEach', { variable, array, body: this.block() });
      }
      if (!this.is('range', 1) && !this.is(':=', 1)) {
        const condition = this.expression();
        return node('While', { condition, body: this.block() });
      }
      return this.rangeFor(this.expectName(), false);
    }

    // PHP: foreach ($a as $x), D: foreach (x; a), C#: foreach (T x in a)
    foreachStatement() {
      const firstToken = this.position;
      this.next();
      this.expect('(');
      const id = this.syntax.id;
      const bindingStart = this.position;
      skipDeclarators(this);
      const first = this.expression();
      const inferred = this.position === bindingStart + 1;
      this.expect({ php: 'as', d: ';' }[id] ?? 'in');
      const second = this.expression();
      if (id === 'd' && this.accept('..')) {
        return dForRange(this, first, second, inferred, firstToken);
      }
      this.expect(')');
      const body = this.block();
      const [element, array] = id === 'php' ? [second, first] : [first, second];
      return node('ForEach', { variable: element.name, array, body });
    }

    // Lua: for _, x in ipairs(a) do ... end
    luaForEach() {
      this.next();
      this.next();
      const variable = this.expectName();
      this.expect('in');
      this.expect('ipairs');
      this.expect('(');
      const array = this.expression();
      this.expect(')');
      const body = this.block();
      this.closeKeywordBlock();
      return node('ForEach', { variable, array, body });
    }

    // Lua: for i = first, last [, stride] do ... end
    numericFor(variable) {
      this.expect('=');
      const start = this.expression();
      this.expect(',');
      const last = this.expression();
      const step = this.accept(',') ? this.expression() : undefined;
      let end = add(last, number(1));
      if (step) {
        const bound = luaRangeBound(start, last, step);
        if (bound === undefined) {
          throw new SyntaxError(luaRangeError, this.peek().line);
        }
        end = number(bound);
      }
      const body = this.block();
      this.closeKeywordBlock();
      return node('CountingLoop', {
        variable,
        start,
        end,
        ...(step && { step }),
        body,
      });
    }

    // for i in range, for my $i (range), for (i <- range)
    rangeFor(variable, parenthesized) {
      const opener = this.syntax.forIn ?? 'in';
      const each = forEachOpener(this.syntax);
      const over = each && each !== opener && this.is(each) ? each : opener;
      this.expect(over);
      if ((this.syntax.family ?? this.syntax.id) === 'rust') {
        this.accept('&');
      }
      const range = loopRange(this, over !== opener);
      if (opener === '(' || parenthesized) {
        this.expect(')');
      }
      const body = controlBody(this);
      this.closeKeywordBlock();
      return range.array
        ? node('ForEach', { variable, ...range, body })
        : node('CountingLoop', { variable, ...range, body });
    }
  };

// Ruby's iteration blocks, loop updates and the ranges a loop counts over.
const withRanges = (Base) =>
  class extends Base {
    rubyLoop(method) {
      this.expect('(');
      const range =
        method === 'step' ? rubySteppedRange(this) : this.rangeExpression();
      if (method === 'each') {
        this.expect(')');
        this.expect('.');
        this.expect('each');
      }
      this.expect('do');
      this.expect('|');
      const variable = this.expectName();
      this.expect('|');
      const body = this.block();
      this.closeKeywordBlock();
      const kind = range.array ? 'ForEach' : 'CountingLoop';
      return node(kind, { variable, ...range, body });
    }

    hasForSeparators(parenthesized) {
      let nested = 0;
      for (let offset = 0; ; offset += 1) {
        const token = this.peek(offset);
        if (token.type === 'end' || token.type === 'newline') {
          return false;
        }
        if (token.type === 'symbol') {
          // A nested expression can itself contain braces, for example
          // scalar(@{$items}) in a Perl counter initializer.
          if (
            nested === 0 &&
            (token.value === '{' || (parenthesized && token.value === ')'))
          ) {
            return false;
          }
          if (token.value === ';' && nested === 0) {
            return true;
          }
          nested += Number(token.value === '(') - Number(token.value === ')');
        }
      }
    }

    isRangeOperator() {
      const { value } = this.peek();
      return (
        ['until', '..<', '...', '..', '..=', 'to'].includes(value) ||
        (value === 'downTo' && this.syntax.id === 'kotlin') ||
        (value === ':' && ['julia', 'r'].includes(this.syntax.id))
      );
    }

    assignmentValue(written) {
      if (stepOperators[written]) {
        return { operator: stepOperators[written], value: number(1) };
      }
      if (this.syntax.preserveBorrows) {
        this.skipLineEnds();
      }
      const operator = written === this.syntax.assignment ? '=' : written;
      return { operator, value: this.expression() };
    }

    forUpdate(allowPrefix = false) {
      const prefix = this.peek().value;
      if (allowPrefix && (prefix === '++' || prefix === '--')) {
        this.next();
        const name = this.expectName();
        return { name, operator: stepOperators[prefix], value: number(1) };
      }
      const name = this.expectName();
      const written = this.next().value;
      if (stepOperators[written]) {
        return { name, operator: stepOperators[written], value: number(1) };
      }
      if (!['+=', '-=', '*=', '/=', '='].includes(written)) {
        throw new SyntaxError(
          `Unsupported loop update "${written}"`,
          this.peek().line
        );
      }
      return { name, operator: written, value: this.expression() };
    }

    // The range a loop counts over, or { array } when the loop visits the
    // elements of an array: `for x in a`, `for (const x of a)`.
    rangeExpression(isArray = false) {
      if (isArray) {
        return { array: this.expression() };
      }
      const dynamic = dynamicRange(this);
      if (dynamic) {
        return dynamic;
      }
      const guardedRSequence = rSequenceGuard(this);
      if (guardedRSequence !== undefined) {
        return rSteppedRange(this, guardedRSequence);
      }
      if (isSwiftStride(this)) {
        return swiftStride(this);
      }
      if (
        this.syntax.id === 'nim' &&
        nimCountdownPrefix.every((token, index) => this.is(token, index))
      ) {
        return nimCountdown(this);
      }
      const direction = rustStepDirection(this);
      if (direction !== undefined) {
        return rustSteppedRange(this, direction);
      }
      if (this.accept('range')) {
        return rangeCall(this);
      }
      const start = this.perlArrayReference() ?? this.additive();
      if (!this.isRangeOperator()) {
        return { array: start };
      }
      const operator = this.next().value;
      return this.rangeUpTo(start, operator, this.additive());
    }

    rangeUpTo(start, operator, last) {
      const progression = explicitProgression(this, start, operator, last);
      if (progression) {
        return progression;
      }
      switch (operator) {
        case 'until':
        case '..<':
          return { start, end: last };
        case '...':
          return (this.syntax.family ?? this.syntax.id) === 'ruby'
            ? { start, end: last }
            : { start, end: add(last, number(1)) };
        case '..':
          return ['rust', 'blood'].includes(
            this.syntax.family ?? this.syntax.id
          )
            ? { start, end: last }
            : { start, end: add(last, number(1)) };
        case '..=':
        case 'to': // Scala
        case ':': // Julia and R
          return { start, end: add(last, number(1)) };
        default:
          throw new SyntaxError(
            `Unsupported range operator "${operator}"`,
            this.peek().line
          );
      }
    }
  };

export const withLoops = (Base) => withRanges(withLoopStatements(Base));

// enumerate advances its own counter before entering the user's suite.
// Neither a continue nor an assignment to the visible index affects it.
function pythonEnumerate(parser) {
  const position = parser.position;
  const { line } = parser.peek();
  const index = parser.expectName();
  parser.expect(',');
  const variable = parser.expectName();
  parser.expect('in');
  parser.expect('enumerate');
  parser.expect('(');
  const array = parser.expression();
  const start = parser.accept(',') ? parser.expression() : number(0);
  parser.expect(')');
  const targets = [index, variable];
  const keys = targets.map(bindingKey);
  if (
    !isIntegerLiteral(start) ||
    keys[0] === keys[1] ||
    targets.some(
      (word) =>
        !bindingKey(word) ||
        reservedWords.python.has(word.toLowerCase()) ||
        word === '__debug__'
    ) ||
    parser.tokens.some(
      (token, i) =>
        token.type === 'name' &&
        token.value === 'enumerate' &&
        (parser.tokens[i + 1]?.value !== '(' ||
          parser.tokens[i - 1]?.value === 'def')
    )
  ) {
    throw new SyntaxError(
      'Expected distinct enumerate targets and an integer start',
      line
    );
  }
  const body = controlBody(parser);
  // A block-scoped target cannot expose Python's final bindings after the loop.
  if (
    parser.tokens
      .slice(parser.position)
      .some((token) => token.type === 'name' && targets.includes(token.value))
  ) {
    throw new SyntaxError('Unsupported enumerate target after loop', line);
  }
  const counter = privateBindingName(parser, 'utEnumerate', position);
  const initialize = node('Declaration', {
    name: counter,
    value: start,
    mutable: true,
  });
  const bind = node('Assignment', {
    name: index,
    operator: '=',
    value: name(counter),
  });
  const advance = node('Assignment', {
    name: counter,
    operator: '+=',
    value: number(1),
  });
  const item = privateBindingName(parser, 'utElement', position);
  const copy = node('Assignment', {
    name: variable,
    operator: '=',
    value: name(item),
  });
  const loop = node('ForEach', {
    variable: item,
    array,
    body: block([bind, copy, advance, ...body.statements]),
  });
  return node('Statements', { statements: [initialize, loop] });
}

const elseWords = ['else', 'elif', 'elsif', 'elseif'];
export const startsElse = (parser, offset = 0) =>
  [...elseWords, parser.syntax.elseIf ?? 'else'].some((word) =>
    parser.is(word, offset)
  );

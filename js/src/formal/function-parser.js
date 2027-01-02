import { inheritOrigin } from '../translation/source-origins.js';
import { cppStringPointerArgument } from './cpp-library.js';
import { SyntaxError } from './lexer.js';
import { restArguments } from './variadic.js';
import { block, name, node } from '../meta/tree.js';
import { prototypeLength, typeHeadLength } from './annotations.js';
import { javaThrowsEnd } from './exception-parser.js';

// The languages whose arrow functions are read as named functions.
const arrowLanguages = new Set(['javascript', 'typescript']);
const modifiers = new Set([
  'public',
  'private',
  'protected',
  'static',
  'internal',
  'final',
  'export',
  'inline',
  'async',
  'local',
]);

const controlWords = new Set([
  'if',
  'else',
  'while',
  'for',
  'foreach',
  'switch',
  'return',
  'do',
  'catch',
  'throw',
]);

export class FunctionParser {
  isFunctionStart() {
    if (this.syntax.functionForm === 'assigned') {
      return (
        this.peek().type === 'name' &&
        this.is(this.syntax.assignment, 1) &&
        this.is('function', 2)
      );
    }
    return this.syntax.functionKeyword
      ? this.isKeywordFunctionStart()
      : this.isPrefixFunctionStart();
  }

  // JavaScript and TypeScript name a function by declaring a constant:
  // `const name = (first, second) => ...` or `const name = single => ...`.
  isArrowFunctionStart() {
    if (
      !arrowLanguages.has(this.syntax.id) ||
      !this.syntax.declarations.includes(this.peek().value) ||
      this.peek(1).type !== 'name' ||
      !this.is('=', 2)
    ) {
      return false;
    }
    if (this.peek(3).type === 'name') {
      return this.is('=>', 4);
    }
    const closing = this.closingParenthesis(3);
    if (closing === undefined) {
      return false;
    }
    // A TypeScript return type may follow the parameters.
    let offset = closing + 1;
    if (this.is(':', offset)) {
      while (
        this.peek(offset).type !== 'end' &&
        this.peek(offset).type !== 'newline' &&
        !this.is('=>', offset)
      ) {
        offset += 1;
      }
    }
    return this.is('=>', offset);
  }

  // A JavaScript or TypeScript class holds functions as static methods:
  // `static name(first, second) { ... }`. Methods of objects need objects in
  // the meta language and are not read.
  isStaticMethodStart() {
    if (!arrowLanguages.has(this.syntax.id) || !this.classDepth) {
      return false;
    }
    let offset = 0;
    while (modifiers.has(this.peek(offset).value)) {
      offset += 1;
    }
    return (
      offset > 0 &&
      this.peek(offset - 1).value === 'static' &&
      this.peek(offset).type === 'name' &&
      this.is('(', offset + 1)
    );
  }

  staticMethodDefinition() {
    while (modifiers.has(this.peek().value)) {
      this.next();
    }
    const functionName = this.expectName();
    const parameters = this.parameterList();
    const returnType = this.accept(':') ? this.typeExpression() : undefined;
    return node('Function', {
      name: functionName,
      parameters,
      returnType,
      body: this.block(),
    });
  }

  // The arrow function as a function of its own: an expression body
  // returns its value.
  arrowFunctionDefinition() {
    this.next();
    const functionName = this.expectName();
    this.expect('=');
    const parameters = this.is('(')
      ? this.parameterList()
      : [{ name: this.expectName(), type: undefined }];
    const returnType = this.accept(':') ? this.typeExpression() : undefined;
    this.expect('=>');
    if (this.is('{')) {
      const body = this.block();
      this.accept(';');
      return node('Function', {
        arrow: 'block',
        name: functionName,
        parameters,
        returnType,
        body,
      });
    }
    const result = this.arrowReturn();
    this.endStatement();
    return node('Function', {
      arrow: result.kind === 'Return' ? 'expression' : 'block',
      name: functionName,
      parameters,
      returnType,
      body: block([result]),
    });
  }

  // [modifiers] function-keyword name
  isKeywordFunctionStart() {
    let offset = 0;
    while (modifiers.has(this.peek(offset).value)) {
      offset += 1;
    }
    return (
      this.is(this.syntax.functionKeyword, offset) &&
      this.peek(offset + 1).type === 'name'
    );
  }

  // Prefix-typed languages: [modifiers] [type] name ( ... ) {
  isPrefixFunctionStart() {
    const offset = this.prefixHeadLength();
    return (
      offset > 0 &&
      this.is('(', offset) &&
      this.peek(offset - 1).type === 'name' &&
      this.isBlockAfterParentheses(offset)
    );
  }

  // The words and type symbols before a function's parameter list.
  prefixHeadLength() {
    if (controlWords.has(this.peek().value)) {
      return 0;
    }
    return typeHeadLength(this);
  }

  // The number of tokens that announce a function defined later, or 0:
  // `int male(int index);` (prototype), `proc male(index: int): int`
  // (heading) or `local male` followed later by `function male` (local).
  announcementLength() {
    switch (this.syntax.forwardDeclarations) {
      case 'prototype':
        return prototypeLength(this);
      case 'heading':
        return this.headingLength();
      case 'local':
        return this.localAnnouncementLength();
      default:
        return 0;
    }
  }

  // A function heading whose line ends before the body marker.
  headingLength() {
    if (!this.isKeywordFunctionStart()) {
      return 0;
    }
    let index = 0;
    while (!['newline', 'end'].includes(this.peek(index).type)) {
      if (this.is(this.syntax.bodyAfter, index)) {
        return 0;
      }
      index += 1;
    }
    return index;
  }

  localAnnouncementLength() {
    const announced = this.peek(1);
    if (
      !this.is('local') ||
      announced.type !== 'name' ||
      !['newline', 'end'].includes(this.peek(2).type)
    ) {
      return 0;
    }
    const defined = this.tokens.some(
      (token, index) =>
        token.value === this.syntax.functionKeyword &&
        this.tokens[index + 1]?.value === announced.value
    );
    return defined ? 2 : 0;
  }

  // Whether the parameter list and any Java throws clause lead to a body.
  isBlockAfterParentheses(offset) {
    const body = javaThrowsEnd(this, this.afterParentheses(offset));
    return body !== undefined && this.is('{', body);
  }

  // The offset of the first token after the parentheses opening at offset,
  // past line ends.
  afterParentheses(offset) {
    let after = (this.closingParenthesis(offset) ?? offset) + 1;
    while (this.peek(after).type === 'newline') {
      after += 1;
    }
    return after;
  }

  // The offset of the ")" closing the parentheses opening at offset.
  closingParenthesis(offset) {
    if (!this.is('(', offset)) {
      return undefined;
    }
    let depth = 0;
    for (let index = offset; this.peek(index).type !== 'end'; index += 1) {
      const { type, value } = this.peek(index);
      if (type === 'symbol') {
        depth += value === '(' ? 1 : value === ')' ? -1 : 0;
      }
      if (depth === 0) {
        return index;
      }
    }
    return undefined;
  }
}
export { arrowLanguages, modifiers };

function nativeIntegerLiteral(id, callee, values) {
  return (
    id === 'nim' &&
    callee === 'system.int' &&
    values.length === 1 &&
    values[0].kind === 'Number' &&
    values[0].type !== 'real' &&
    Number.isSafeInteger(values[0].value)
  );
}

// In Rust syntax (value.field)(arg) calls the stored function, while
// value.field(arg) looks up a method. A simple dotted name is flattened.
function callTarget(parser, expression) {
  if (
    !['rust', 'rattle'].includes(parser.syntax.id) ||
    parser.tokens[parser.position - 1]?.value !== ')'
  ) {
    return expression;
  }
  if (expression.kind === 'Method') {
    return node('RattleProjection', {
      object: expression.receiver,
      name: expression.name,
    });
  }
  if (expression.kind === 'Name' && expression.name.includes('.')) {
    const dot = expression.name.lastIndexOf('.');
    return node('RattleProjection', {
      object: name(expression.name.slice(0, dot)),
      name: expression.name.slice(dot + 1),
    });
  }
  return expression;
}

// Constructing the node outside the parser leaves the entire postfix
// expression, including its callee, as the observed concrete production.
export function postfixCall(parser, calleeExpression, typeArguments) {
  const expression = callTarget(parser, calleeExpression);
  const pointerArgument = typeArguments
    ? undefined
    : cppStringPointerArgument(parser, expression);
  const values = restArguments(parser, expression) ?? parser.callArguments();
  if (pointerArgument?.kind === 'Text') {
    return pointerArgument;
  }
  if (pointerArgument) {
    values[0] = inheritOrigin(pointerArgument, values[0]);
  }
  const member = expression.kind === 'Method';
  if (!member && expression.kind !== 'Name') {
    return node('Invoke', { target: expression, arguments: values });
  }
  const callee = member ? `.${expression.name}` : calleeName(expression);
  if (nativeIntegerLiteral(parser.syntax.id, callee, values)) {
    return values[0];
  }
  // An owned argument nested inside another call has no return slot
  // where the text writer could restore its String constructor.
  const owned =
    parser.syntax.preserveBorrows &&
    ['String::new', 'String::from'].includes(callee);
  return node(typeArguments ? 'CppTemplateCall' : 'Call', {
    callee,
    ...(owned && { type: 'source:String' }),
    arguments: member ? [expression.receiver, ...values] : values,
    ...(typeArguments ? { typeArguments } : {}),
  });
}

export function calleeName(expression) {
  if (expression.kind !== 'Name') {
    throw new SyntaxError('Only named functions can be called', 0);
  }
  return expression.name;
}

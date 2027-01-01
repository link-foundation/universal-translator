// Declaration and parameter annotations are explicit expression nodes.
import { javaInterface } from './callbacks.js';
import { functionType } from '../meta/callables.js';
import { node, walk } from '../meta/tree.js';
import { prefixType, sourceType } from './type-metadata.js';
import { SyntaxError, tokenize } from './lexer.js';
import {
  cppFirstArgumentIsExpression,
  cppQualifiedParameter,
  cppStringInitializer,
  isCppFixedArray,
} from './cpp-library.js';

const annotatedLanguages = new Set(['java', 'kotlin', 'python']);

// Commas inside a generic type are not parameter separators. A lexer may
// combine the closing brackets of nested Java generics into one >> token.
export function typeDepth(value, brackets = 0) {
  // Array brackets already protect nested types. A shift in the length
  // expression must not change the enclosing generic's delimiter depth.
  if (brackets && value !== '[' && value !== ']') {
    return 0;
  }
  return ['<', '['].includes(value)
    ? 1
    : ({ '>': -1, ']': -1, '>>': -2, '<<': 2 }[value] ?? 0);
}

function cppCallbackHead(parser) {
  return (
    parser.syntax.id === 'cpp' &&
    ['std', '::', 'function', '<'].every((value, i) => parser.is(value, i))
  );
}

function typeToken(token, depth, callback, fixedArray) {
  if (
    token.type === 'name' ||
    ['*', '::', '.', '[', ']', '<', '>', '>>'].includes(token.value)
  ) {
    return true;
  }
  if (depth <= 0) {
    return false;
  }
  return (
    [',', '?'].includes(token.value) ||
    (callback && depth === 1 && ['(', ')'].includes(token.value)) ||
    (fixedArray && token.type === 'number')
  );
}

export function typeHeadLength(parser) {
  if (
    ((parser.syntax.id === 'd' && parser.is('delegate', 1)) ||
      (parser.syntax.id === 'dart' && parser.is('Function', 1))) &&
    parser.is('(', 2)
  ) {
    const after = parser.afterParentheses(2);
    return parser.peek(after).type === 'name' ? after + 1 : 0;
  }
  if (
    parser.syntax.id === 'csharp' &&
    parser.is('from') &&
    parser.is('in', 2)
  ) {
    return 0;
  }
  let offset = 0;
  let depth = 0;
  const cppFixedArray = isCppFixedArray(parser);
  const callback = cppCallbackHead(parser);
  while (true) {
    const token = parser.peek(offset);
    if (
      parser.syntax.id === 'cpp' &&
      ['>>', '>'].includes(token.value) &&
      depth + typeDepth(token.value) < 0
    ) {
      return offset;
    }
    if (!typeToken(token, depth, callback, cppFixedArray)) {
      return offset;
    }
    depth += typeDepth(token.value);
    offset += 1;
  }
}

export function prototypeLength(parser) {
  const offset = parser.prefixHeadLength();
  if (
    offset < 2 ||
    parser.peek(offset - 1).type !== 'name' ||
    cppStringInitializer(parser, offset) ||
    cppFirstArgumentIsExpression(parser, offset)
  ) {
    return 0;
  }
  // A dotted or namespace-qualified callee is a single declarator.
  let nameStart = offset - 1;
  while (
    nameStart > 0 &&
    ['.', '::'].includes(parser.peek(nameStart - 1).value)
  ) {
    nameStart -=
      nameStart > 1 && parser.peek(nameStart - 2).type === 'name' ? 2 : 1;
  }
  const end = nameStart > 0 && parser.closingParenthesis(offset);
  return end && parser.is(';', end + 1) ? end + 2 : 0;
}

// Read a parameter from its declaration words. In a
// C-family parameter list, `char *args[]` adjusts to `char **args`.
function takeParameter(syntax, words) {
  if (
    (syntax.family ?? syntax.id) === 'c' &&
    words.at(-2) === '[' &&
    words.at(-1) === ']'
  ) {
    const type = words.slice(0, -3).join(' ');
    if (['c', 'objc'].includes(syntax.id) && type === 'const char *') {
      return { name: words.at(-3), type: 'array<text>' };
    }
    if (/^(?:const )?(?:int|long long|double)(?: const)?$/u.test(type)) {
      const [name] = words.splice(-3, 1);
      return { name, type: sourceType(words.join(' ')) };
    }
  }
  const charPointerArray =
    ['c', 'cpp'].includes(syntax.id) &&
    words.length === 5 &&
    words[0] === 'char' &&
    words[1] === '*' &&
    words[3] === '[' &&
    words[4] === ']';
  const name = charPointerArray ? words.splice(2, 3, '*')[0] : words.pop();
  return prefixParameter(syntax, name, words);
}

function prefixParameter(syntax, name, words) {
  if (syntax.id === 'cpp' && words.at(-1) === '&' && !words.includes('const')) {
    const type = prefixType(syntax.id, words.slice(0, -1).join(' '));
    if (type?.startsWith('array')) {
      return { name, type, passing: 'mutable-reference' };
    }
  }
  return { name, type: prefixType(syntax.id, words.join(' ')) };
}

// Array declarators in C parameter lists describe pointers. In particular,
// sizeof on a parameter measures a pointer in the source ABI.
export function rejectCArrayParameterSize(parser, parameters, body) {
  if ((parser.syntax.family ?? parser.syntax.id) !== 'c') {
    return;
  }
  const arrays = new Set(
    parameters
      .filter(({ type }) => type?.startsWith('array'))
      .map(({ name }) => name)
  );
  if (arrays.size) {
    walk(body, (current) => {
      if (
        current.kind === 'SizeOf' &&
        current.operand.kind === 'Name' &&
        arrays.has(current.operand.name)
      ) {
        throw new SyntaxError(
          'sizeof on a C array parameter measures a pointer',
          parser.peek().line
        );
      }
    });
  }
}

export const withAnnotations = (Base) =>
  class extends Base {
    annotations() {
      const annotations = [];
      while (annotatedLanguages.has(this.syntax.id) && this.accept('@')) {
        annotations.push(node('Annotation', { expression: this.postfix() }));
        this.skipLineEnds();
      }
      return annotations;
    }

    item() {
      const annotations = this.annotations();
      const item = javaInterface(this) ?? super.item();
      return annotations.length ? { ...item, annotations } : item;
    }

    parameterList() {
      if (this.syntax.id === 'kotlin') {
        return this.annotatedParameters();
      }
      if (this.syntax.typed !== 'prefix') {
        return super.parameterList();
      }
      this.expect('(');
      const parameters = [];
      this.skipLineEnds();
      if (
        ['c', 'cpp', 'objc'].includes(this.syntax.id) &&
        this.is('void') &&
        this.is(')', 1)
      ) {
        this.next();
      }
      while (!this.is(')')) {
        const annotations = this.annotations();
        const words = parameterWords(this);
        const parameter =
          this.syntax.id === 'c' && words.includes('(')
            ? functionPointer(words, this.peek().line)
            : takeParameter(this.syntax, words);
        const cppType = cppQualifiedParameter(this.syntax, words);
        parameters.push({
          ...parameter,
          ...(cppType ? { cppType } : {}),
          ...(annotations.length ? { annotations } : {}),
        });
        if (!this.accept(',')) {
          break;
        }
        this.skipLineEnds();
      }
      this.expect(')');
      return parameters;
    }

    annotatedParameters() {
      this.expect('(');
      this.skipLineEnds();
      const parameters = [];
      while (!this.is(')')) {
        const annotations = this.annotations();
        const name = this.expectName();
        const type = this.accept(':') ? this.typeExpression() : undefined;
        parameters.push({
          name,
          type,
          ...(annotations.length ? { annotations } : {}),
        });
        this.skipLineEnds();
        if (!this.accept(',')) {
          break;
        }
        this.skipLineEnds();
      }
      this.expect(')');
      return parameters;
    }

    pythonParameter(name) {
      // Read inline metadata directly. Joining token values would turn
      // string arguments into identifiers or operators before parsing.
      let parser = this;
      if (!(this.is('Annotated') && this.is('[', 1))) {
        const type = this.typeHint();
        if (!type?.startsWith('source:Annotated[')) {
          return { name, type };
        }
        parser = new this.constructor(
          tokenize(type.slice('source:'.length), this.syntax),
          this.syntax
        );
      }
      parser.expect('Annotated');
      parser.expect('[');
      const type = parser.typeHint();
      const annotations = [];
      while (parser.accept(',')) {
        annotations.push(
          node('Annotation', { expression: parser.expression() })
        );
      }
      parser.expect(']');
      return { name, type, annotations };
    }
  };

// A callback declarator encloses its name in (*...) and has a second
// parameter list. Empty parentheses in pre-C23 C are not a prototype.
function functionPointer(words, line) {
  const match =
    /^(void|int|long long|bool|double) \( \* ([A-Za-z_]\w*) \) \( (void|(?:int|long long|bool|double)(?: , (?:int|long long|bool|double))*) \)$/u.exec(
      words.join(' ')
    );
  if (!match) {
    throw new SyntaxError('Unsupported C callback parameter', line);
  }
  const [, returns, name, args] = match;
  return {
    name,
    type: functionType(
      args === 'void' ? [] : args.split(' , ').map(sourceType),
      sourceType(returns)
    ),
  };
}

function parameterWords(parser) {
  const words = [];
  let depth = 0;
  while (depth > 0 || (!parser.is(',') && !parser.is(')'))) {
    if (
      ['c', 'd', 'dart'].includes(parser.syntax.id) &&
      (parser.is('(') || parser.is(')'))
    ) {
      depth += parser.is('(') ? 1 : -1;
    } else {
      depth += typeDepth(parser.peek().value);
    }
    if (parser.peek().type === 'newline') {
      parser.next();
    } else {
      words.push(parser.next().value);
    }
  }
  return words;
}

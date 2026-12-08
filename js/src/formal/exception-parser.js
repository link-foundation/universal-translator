// Exception bodies and handlers retain their control-flow boundaries.
import { node } from '../meta/tree.js';
import { exceptionMarker } from './exception-handlers.js';
import { SyntaxError } from './lexer.js';
import { sourceType } from './type-metadata.js';

const languages = new Set(['cpp', 'javascript', 'typescript', 'python']);
const distinctCppTypes = new Set([
  'bool',
  'char',
  'double',
  'float',
  'int',
  'long',
  'short',
]);

function afterLineEnds(parser, offset) {
  while (parser.peek(offset).type === 'newline') {
    offset += 1;
  }
  return offset;
}

// Java's checked exception declarations affect type checking. Execution uses
// the method body, so the shared program only needs to recognize the suffix.
export function javaThrowsEnd(parser, offset) {
  if (parser.syntax.id !== 'java') {
    return offset;
  }
  let end = afterLineEnds(parser, offset);
  if (!parser.is('throws', end)) {
    return offset;
  }
  do {
    end = afterLineEnds(parser, end + 1);
    if (parser.peek(end).type !== 'name') {
      return undefined;
    }
    end = afterLineEnds(parser, end + 1);
  } while (parser.is('.', end) || parser.is(',', end));
  return end;
}

function cppIntLiteral(tokens) {
  const literal = tokens.at(-1);
  return (
    (tokens.length === 1 || (tokens.length === 2 && tokens[0].value === '-')) &&
    literal?.type === 'number' &&
    /^(0|[1-9]\d{0,4})$/.test(literal.value) &&
    Number(literal.value) <= 32767
  );
}

function textExceptionPayload(value, language) {
  const contents =
    language === 'python' &&
    value?.kind === 'Call' &&
    value.callee === 'BaseException'
      ? value.arguments
      : ['javascript', 'typescript'].includes(language) &&
          value?.kind === 'ArrayLiteral'
        ? value.elements
        : [];
  const [marker, tag, payload] = contents;
  if (
    contents.length === 3 &&
    marker.kind === 'Text' &&
    marker.value === exceptionMarker &&
    tag.kind === 'Text' &&
    tag.value === 'text' &&
    payload.kind === 'Text'
  ) {
    return payload;
  }
}

export const withExceptionParser = (Base) =>
  class extends Base {
    statement() {
      if (languages.has(this.syntax.id)) {
        if (this.is('try')) {
          return this.tryStatement();
        }
        if (this.is(this.syntax.id === 'python' ? 'raise' : 'throw')) {
          this.next();
          if (this.syntax.id === 'cpp') {
            while (this.peek().type === 'newline') {
              this.next();
            }
          }
          const start = this.position;
          const value = this.isStatementEnd() ? undefined : this.expression();
          const cppType =
            this.syntax.id === 'cpp' &&
            cppIntLiteral(this.tokens.slice(start, this.position))
              ? 'int'
              : undefined;
          this.endStatement();
          const payload = textExceptionPayload(value, this.syntax.id);
          return node('Throw', {
            value: payload ?? value,
            mode:
              this.syntax.id === 'python' && !payload ? 'exception' : 'value',
            ...(cppType && { cppType }),
          });
        }
      }
      return super.statement();
    }

    tryStatement() {
      this.expect('try');
      const body = this.block();
      const handlers = [];
      this.skipLineEnds();
      const python = this.syntax.id === 'python';
      while (this.accept(python ? 'except' : 'catch')) {
        const parameter = this.catchParameter();
        handlers.push(node('Catch', { ...parameter, body: this.block() }));
        this.skipLineEnds();
      }
      const success = python && this.accept('else') ? this.block() : undefined;
      this.skipLineEnds();
      const finalizer = this.accept('finally') ? this.block() : undefined;
      if (!handlers.length && !finalizer) {
        throw new SyntaxError(
          'A try statement needs a handler or finally block',
          this.peek().line
        );
      }
      return node('Try', { body, handlers, success, finalizer });
    }

    catchParameter() {
      let name;
      let type;
      if (this.syntax.id === 'python') {
        if (!this.is(':')) {
          const words = [];
          while (!this.is('as') && !this.is(':')) {
            words.push(this.next().value);
          }
          type = `source:${words.join('')}`;
          if (this.accept('as')) {
            name = this.expectName();
          }
        }
      } else if (this.accept('(')) {
        if (this.syntax.id === 'cpp') {
          return this.cppCatchParameter();
        }
        name = this.expectName();
        this.expect(')');
      }
      return { name, type };
    }

    cppCatchParameter() {
      const tokens = [];
      while (!this.is(')')) {
        tokens.push(this.next());
      }
      this.expect(')');
      const words = tokens.map(({ value }) => value);
      if (words.join('') === '...') {
        return { cppType: '...' };
      }
      const name = words.length > 1 ? words.pop() : undefined;
      const type = sourceType(words.join(' '));
      const cppType =
        words.length === 1 &&
        distinctCppTypes.has(words[0]) &&
        (!name ||
          (tokens[1].type === 'name' && !['const', 'volatile'].includes(name)))
          ? words[0]
          : undefined;
      return { name, type, ...(cppType && { cppType }) };
    }
  };

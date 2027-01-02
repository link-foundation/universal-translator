// Native C-family assignment/comma expressions preserve evaluation sequences.
import { node } from '../meta/tree.js';
import { powerSymbol } from './power.js';
const supported = (parser) => ['c', 'cpp', 'objc'].includes(parser.syntax.id);
export const withEvaluationParser = (Base) =>
  class extends Base {
    // Calls written without parentheses: puts value, print value
    commandCall(qualified) {
      const written = this.next().value;
      const callee = qualified ?? written;
      const ends = ['newline', 'end'].includes(this.peek().type);
      const values = ends ? [] : [this.expression()];
      while (!ends && this.accept(',')) {
        values.push(this.expression());
      }
      this.endStatement();
      return node('Evaluate', {
        expression: node('Call', { callee, arguments: values }),
      });
    }

    readCommandCall() {
      if (
        this.syntax.id === 'nim' &&
        this.is('stdout') &&
        this.is('.', 1) &&
        this.is('write', 2) &&
        this.isCommandCall(2)
      ) {
        this.position += 2;
        return this.commandCall('stdout.write');
      }
      return this.isCommandCall() ? this.commandCall() : undefined;
    }

    // Ruby allows calls without parentheses, such as `puts "Hello"`.
    isCommandCall(offset = 0) {
      const { commandCalls } = this.syntax;
      const head = this.peek(offset);
      if (
        !commandCalls ||
        head.type !== 'name' ||
        (Array.isArray(commandCalls) && !commandCalls.includes(head.value))
      ) {
        return false;
      }
      const following = this.peek(offset + 1);
      if (this.is('(', offset + 1)) {
        return this.groupedPrint(offset, head, following);
      }
      // A bare `print` prints an empty line.
      if (
        Array.isArray(commandCalls) &&
        ['newline', 'end'].includes(following.type)
      ) {
        return true;
      }
      return (
        (['text', 'number', 'name'].includes(following.type) ||
          (following.value === '-' &&
            [this.syntax.print?.line, this.syntax.print?.write].includes(
              head.value
            ))) &&
        following.line === head.line &&
        !['do', 'then', 'if'].includes(following.value)
      );
    }

    groupedPrint(offset, head, following) {
      if (following.type !== 'symbol' || following.line !== head.line) {
        return false;
      }
      // Ruby distinguishes puts (x) * y from puts(x) * y by the space.
      // Python 2's print statement keeps the operator even without a space.
      const spaced = following.rawSpan?.[0] > head.rawSpan?.[1];
      if (
        ((this.syntax.family ?? this.syntax.id) === 'ruby' &&
          spaced &&
          ['puts', 'print'].includes(head.value)) ||
        (this.syntax.printStatement && head.value === 'print')
      ) {
        const close = this.closingParenthesis(offset + 1);
        if (close === undefined) {
          return false;
        }
        const next = this.peek(close + 1);
        return (
          ['symbol', 'name'].includes(next.type) &&
          (next.value === powerSymbol(this.syntax.id) ||
            this.levels.some((level) =>
              Object.values(level).some((operators) =>
                operators.includes(next.value)
              )
            ))
        );
      }
      return false;
    }

    expression() {
      const left = super.expression();
      return supported(this) && left.kind === 'Name' && this.accept('=')
        ? node('AssignmentExpression', {
            name: left.name,
            value: this.expression(),
          })
        : left;
    }
    primary() {
      if (!supported(this) || !this.accept('(')) {
        return super.primary();
      }
      const values = [this.expression()];
      while (this.accept(',')) {
        values.push(this.expression());
      }
      this.expect(')');
      const value = values.pop();
      return values.length
        ? node('ExpressionSequence', { steps: values, value })
        : value;
    }
  };

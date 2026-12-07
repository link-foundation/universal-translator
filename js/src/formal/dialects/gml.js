// GameMaker Language: a script with JavaScript's statements and functions,
// whose output is show_debug_message and whose template strings are
// $"text {value}". Arrays are spelled in array-spellings.js.

import { lowerBufferedGmlLines } from '../gml-output.js';

const emitter = (Base) =>
  class GameMakerEmitter extends Base {
    program(program) {
      return super.program(lowerBufferedGmlLines(program));
    }

    countingLoop({ variable, start, end, body, step }) {
      if (step) {
        throw new Error('GameMaker counting loops require a unit step');
      }
      const initial = this.expression(start);
      const limit = this.expression(end, 5);
      this.openBlock(
        `for (var ${variable} = ${initial}; ${variable} < ${limit}; ${variable}++)`
      );
      this.body(body);
      this.closeBlock();
    }

    quote(value) {
      if (!value.includes('\0')) {
        return super.quote(value);
      }
      return `(${value
        .split('\0')
        .map((part) => super.quote(part))
        .join(' + chr(0) + ')})`;
    }

    // show_debug_message ends every line it writes.
    print({ value, newline }) {
      if (!newline) {
        throw new Error(
          `${this.syntax.label} writes whole lines only (show_debug_message)`
        );
      }
      return this.ownSpelling(
        'print.line',
        `show_debug_message(${this.expression(value)});`
      );
    }

    // Join text with literal braces or NUL explicitly.
    interpolation(parts) {
      const needsConcatenation = parts.some(
        (part) =>
          part.kind === 'Text' &&
          (/[{}]/.test(part.value) || part.value.includes('\0'))
      );
      return needsConcatenation
        ? this.concatenation(parts)
        : this.embedded(parts, { prefix: '$', open: '{', close: '}' });
    }
  };

export const gml = { emitter };

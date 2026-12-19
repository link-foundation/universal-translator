import { usedNames } from '../../meta/for-each.js';
import { currentLoopControl } from '../../meta/loop-control.js';
import { walk } from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';

const local = ['_root_', '.', 'scala', '.', 'Predef', '.', 'locally', '{'];
const allocate = [
  '=',
  'new',
  '_root_',
  '.',
  'scala',
  '.',
  'util',
  '.',
  'control',
  '.',
  'Breaks',
];
const loops = new Set(['While', 'CountingLoop', 'ForEach']);
const isBreak = (statement) =>
  statement.kind === 'LoopControl' && statement.action === 'break';

// A Breaks transfer is a throwable. Only bind it through ordinary branches,
// where no handler or nested loop can interfere with the nearest loop exit.
function branchLeaves(statement, visit) {
  if (statement.kind === 'Block' || statement.kind === 'Statements') {
    statement.statements.forEach((child) => branchLeaves(child, visit));
  } else if (statement.kind === 'If') {
    branchLeaves(statement.then, visit);
    if (statement.otherwise) {
      branchLeaves(statement.otherwise, visit);
    }
  } else {
    visit(statement);
  }
}

const parser = (Base) =>
  class ScalaParser extends Base {
    statement() {
      if (!local.every((word, index) => this.is(word, index))) {
        return super.statement();
      }
      const wrapper = this.position;
      this.position += local.length;
      this.skipSeparators();
      if (
        !this.is('val') ||
        this.peek(1).type !== 'name' ||
        !allocate.every((word, index) => this.is(word, index + 2))
      ) {
        this.position = wrapper;
        return super.statement();
      }
      this.expect('val');
      const binding = this.expectName();
      for (const word of allocate) {
        this.expect(word);
      }
      if (this.accept('(')) {
        this.expect(')');
      }
      this.skipSeparators();
      for (const word of [binding, '.', 'breakable', '{']) {
        this.expect(word);
      }
      this.skipSeparators();
      const start = this.position;
      const error = (message) => new SyntaxError(message, this.peek().line);
      if (!this.is('while') && !this.is('for')) {
        throw error('Expected one loop in Scala breakable block');
      }
      const loop = this.statement();
      if (!loops.has(loop.kind)) {
        throw error('Expected one loop in Scala breakable block');
      }
      const references = this.tokens
        .slice(start, this.position)
        .filter((token) => token.type === 'name' && token.value === binding);
      let restored = 0;
      branchLeaves(loop.body, (statement) => {
        const expression = statement.expression;
        if (
          statement.kind === 'Evaluate' &&
          expression.kind === 'Call' &&
          expression.callee === `${binding}.break` &&
          expression.arguments.length === 0
        ) {
          statement.kind = 'LoopControl';
          statement.action = 'break';
          delete statement.expression;
          restored += 1;
        }
      });
      if (!restored || references.length !== restored) {
        throw error('Scala Breaks binding is used outside an owned loop exit');
      }
      this.skipSeparators();
      this.expect('}');
      this.skipSeparators();
      this.expect('}');
      return loop;
    }
  };

const emitter = (Base) =>
  class ScalaEmitter extends Base {
    program(program) {
      this.scalaNames = usedNames(program);
      walk(program, (node) => {
        if (typeof node.callee === 'string') {
          this.scalaNames.add(node.callee.split('.', 1)[0]);
        }
      });
      this.scalaExitIndex = 0;
      return super.program(program);
    }

    statement(statement) {
      if (isBreak(statement) && this.scalaExit) {
        return this.line(`${this.scalaExit}.break()`);
      }
      if (
        !loops.has(statement.kind) ||
        !currentLoopControl(statement.body, 'break')
      ) {
        return super.statement(statement);
      }
      branchLeaves(statement.body, (leaf) => {
        if (!isBreak(leaf) && currentLoopControl(leaf, 'break')) {
          throw new Error(
            'Cannot emit Scala loop exit inside a protected statement'
          );
        }
      });
      let binding;
      do {
        this.scalaExitIndex += 1;
        binding = `utLoopExit${this.scalaExitIndex}`;
      } while (this.scalaNames.has(binding));
      this.openBlock('_root_.scala.Predef.locally');
      this.line(`val ${binding} = new _root_.scala.util.control.Breaks`);
      this.openBlock(`${binding}.breakable`);
      const previous = this.scalaExit;
      this.scalaExit = binding;
      try {
        super.statement(statement);
      } finally {
        this.scalaExit = previous;
      }
      this.closeBlock();
      this.closeBlock();
      return undefined;
    }
  };

export const scala = { parser, emitter };

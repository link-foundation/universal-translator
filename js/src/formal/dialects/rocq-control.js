import { node } from '../../meta/tree.js';
import { actionScope } from './rocq-actions.js';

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
      const hostLoop =
        this.is('HostIO') && this.is('.', 1) ? this.peek(2).value : undefined;
      const breaks = [
        'loop_while_break',
        'for_range_break',
        'for_each_text_break',
      ].includes(hostLoop);
      if (breaks && !this.hostLibraryLoaded) {
        throw new Error('Rocq loop exit requires Load common_library_io.');
      }
      const effectful = ['loop_while_break', 'loop_while_io'].includes(
        hostLoop
      );
      if (effectful || this.accept('loop_while')) {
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
      if (['for_each_text', 'for_each_text_break'].includes(hostLoop)) {
        this.position += 3;
        const array = this.atom();
        const { variable, body } = this.loopBody(true, binding, breaks);
        return node('ForEach', { variable, array, body });
      }
      if (breaks) {
        this.position += 3;
      } else {
        this.expect('for_range');
      }
      const start = this.atom();
      const end = this.atom();
      const { variable, body } = this.loopBody(true, binding, breaks);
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

export { controlParser };

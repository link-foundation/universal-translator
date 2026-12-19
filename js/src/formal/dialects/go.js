import { SyntaxError } from '../lexer.js';
import { block, node } from '../../meta/tree.js';
import { rejectSwitchBreak } from '../loop-control.js';

const caseStart = ['case', 'default', '}'];

const parser = (Base) =>
  class GoParser extends Base {
    statement() {
      const current = this.peek();
      if (this.is('switch')) {
        return this.switchStatement();
      }
      if (current.type === 'name' && current.value === 'fallthrough') {
        throw new SyntaxError(
          `Unsupported Go statement "${current.value}"`,
          current.line
        );
      }
      return super.statement();
    }

    switchStatement() {
      const token = this.next();
      if (!this.accept('{')) {
        throw new SyntaxError(
          'Go switch expressions and initializers are unsupported',
          token.line
        );
      }
      this.skipSeparators();
      const leading = [];
      while (this.peek().type === 'comment') {
        leading.push(this.item());
        this.skipSeparators();
      }
      const cases = [];
      let fallback;
      while (!this.accept('}')) {
        const label = this.accept('default');
        if (label) {
          if (fallback) {
            throw new SyntaxError('Duplicate Go switch default', label.line);
          }
          fallback = this.switchBody();
        } else {
          this.expect('case');
          const condition = this.switchCondition();
          cases.push({ condition, then: this.switchBody() });
        }
      }
      return this.switchBranches(cases, fallback, leading);
    }

    switchCondition() {
      let condition = this.expression();
      while (this.accept(',')) {
        while (this.peek().type === 'newline') {
          this.next();
        }
        condition = node('Binary', {
          operator: 'or',
          left: condition,
          right: this.expression(),
        });
      }
      return condition;
    }

    switchBody() {
      this.expect(':');
      const statements = this.items(() =>
        caseStart.some((keyword) => this.is(keyword))
      );
      rejectSwitchBreak(statements);
      return block(statements);
    }

    switchBranches(cases, fallback, leading) {
      // The first match wins. A default is tested last wherever it appears.
      const branch = cases.reduceRight(
        (otherwise, entry) => node('If', { ...entry, otherwise }),
        fallback
      );
      const statement = cases.length
        ? branch
        : fallback &&
          node('If', {
            condition: node('Boolean', { value: true }),
            then: fallback,
          });
      if (statement && leading.length === 0) {
        return statement;
      }
      return node('Statements', {
        statements: statement ? [...leading, statement] : leading,
      });
    }
  };

export const go = { parser };

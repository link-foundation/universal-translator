import { SyntaxError } from '../lexer.js';
import { block, node, walk } from '../../meta/tree.js';
import { neutralName, reservedWords } from '../names.js';
import { rejectSwitchBreak } from '../loop-control.js';
import { defaultValues } from './shared.js';

const caseStart = ['case', 'default', '}'];

const key = (word) => neutralName(word).replaceAll('-', '');

// Hoisting a Go if initializer is safe only when the name cannot be
// observed outside this if or shadowed by either branch.
function checkInitializer(parser, start, conditionStart, variable, branch) {
  const target = key(variable);
  const reject = () => {
    throw new SyntaxError(
      'Expected a local Go if binding',
      parser.tokens[start].line
    );
  };
  if (!target || reservedWords.go.has(variable.toLowerCase())) {
    reject();
  }
  parser.tokens.forEach((token, i) => {
    if (i === start || token.type !== 'name' || key(token.value) !== target) {
      return;
    }
    if (
      i < conditionStart ||
      i >= parser.position ||
      token.value !== variable
    ) {
      reject();
    }
  });
  let used = false;
  walk(branch, (item) => {
    const read = item.kind === 'Name' ? item.name : item.callee;
    if (typeof read === 'string' && read.split('.')[0] === variable) {
      used = true;
    }
    if (
      (item.kind === 'Declaration' && item.name === variable) ||
      item.variable === variable
    ) {
      reject();
    }
  });
  if (!used) {
    reject();
  }
}

function initializedIf(parser) {
  parser.expect('if');
  const start = parser.position;
  const variable = parser.expectName();
  parser.expect(':=');
  const value = parser.expression();
  if (value.kind === 'Name' && value.name === 'nil') {
    throw new SyntaxError(
      'Expected a typed Go initializer',
      parser.tokens[start].line
    );
  }
  parser.expect(';');
  const conditionStart = parser.position;
  const condition = parser.condition();
  const then = parser.block();
  let otherwise;
  if (parser.accept('else')) {
    otherwise = parser.is('if') ? parser.statement() : parser.block();
    if (otherwise.kind === 'Statements') {
      otherwise = block(otherwise.statements);
    }
  }
  const branch = node('If', { condition, then, otherwise });
  checkInitializer(parser, start, conditionStart, variable, branch);
  return node('Statements', {
    statements: [
      node('Declaration', { name: variable, value, mutable: true }),
      branch,
    ],
  });
}

const scalarTypes = new Map([
  ['int', 'integer'],
  ['float64', 'real'],
  ['bool', 'boolean'],
  ['string', 'text'],
]);

function singleZeroVariable(variable, type) {
  return (
    ['text', 'boolean'].includes(type) &&
    key(variable) &&
    !reservedWords.go.has(variable.toLowerCase())
  );
}

// Recognize only a complete zero-valued VarSpec. Explicit initializers
// and compound types belong to the ordinary declaration reader.
function zeroVariableType(parser) {
  let offset = 2;
  while (parser.is(',', offset)) {
    offset += 2;
  }
  const type = scalarTypes.get(parser.peek(offset).value);
  if (!type || parser.peek(offset).type !== 'name') {
    return undefined;
  }
  const after = offset + 1;
  if (
    !parser.is(';', after) &&
    !parser.is('}', after) &&
    !['newline', 'end'].includes(parser.peek(after).type) &&
    !parser.peek(after).trailing
  ) {
    return undefined;
  }
  // Existing numeric declarations already get their zero from the writer.
  // Leave single special names to that same declaration path.
  if (offset === 2 && !singleZeroVariable(parser.peek(1).value, type)) {
    return undefined;
  }
  return type;
}

function zeroVariables(parser) {
  const type = zeroVariableType(parser);
  if (!type) {
    return undefined;
  }
  parser.expect('var');
  const statements = [];
  const seen = new Set();
  do {
    const { line } = parser.peek();
    const variable = parser.expectName();
    const target = key(variable);
    if (
      !target ||
      seen.has(target) ||
      reservedWords.go.has(variable.toLowerCase())
    ) {
      throw new SyntaxError('Expected distinct Go variable names', line);
    }
    seen.add(target);
    const value =
      type === 'real'
        ? node('Number', { value: 0, type })
        : { ...defaultValues[type] };
    statements.push(
      node('Declaration', { name: variable, type, value, mutable: true })
    );
  } while (parser.accept(','));
  parser.expectName();
  parser.endStatement();
  return statements.length === 1
    ? statements[0]
    : node('Statements', { statements });
}

const parser = (Base) =>
  class GoParser extends Base {
    statement() {
      const current = this.peek();
      if (this.is('var')) {
        return zeroVariables(this) ?? super.statement();
      }
      if (this.is('if') && this.is(':=', 2)) {
        return initializedIf(this);
      }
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

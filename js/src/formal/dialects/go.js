import { SyntaxError } from '../lexer.js';
import { block, name, node, number, text, walk } from '../../meta/tree.js';
import { neutralName, reservedWords } from '../names.js';
import { rejectSwitchBreak } from '../loop-control.js';
import { defaultValues } from './shared.js';
import { privateBindingName } from '../loop-parser.js';
import { goSpecificationEnd, scalarLiteralType } from '../function-forms.js';
import { sourceType } from '../type-metadata.js';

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
function zeroVariableType(parser, offset) {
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

// The generic declaration reader treats [N]T as a type with a scalar
// default. Reuse the fixed-array copy checks for all zero-filled arrays.
function variableSpecsStart(parser) {
  let offset = 2;
  while (parser.is(',', offset)) {
    offset += 2;
  }
  return (
    parser.is('(', 1) ||
    zeroVariableType(parser, offset) ||
    (offset > 2 && (parser.is('=', offset) || parser.is('=', offset + 1))) ||
    (parser.is('[', offset) && !parser.is(']', offset + 1))
  );
}

function variableSpecs(parser) {
  if (!variableSpecsStart(parser)) {
    return undefined;
  }
  parser.expect('var');
  const grouped = parser.accept('(');
  const statements = [];
  const seen = new Set();
  while (!grouped || !parser.accept(')')) {
    if (grouped && parser.peek().type === 'comment') {
      statements.push(parser.item());
      continue;
    }
    const { line } = parser.peek();
    const reject = () => {
      throw new SyntaxError('Expected a Go variable specification', line);
    };
    const names = variableNames(parser, seen, reject);
    const read = parser.accept('[') ? zeroArrays : scalarVariables;
    statements.push(...read(parser, names, reject));
    if (!grouped) {
      if (parser.is(',')) {
        reject();
      }
      break;
    }
    if (!goSpecificationEnd(parser)) {
      reject();
    }
    parser.accept(';');
  }
  parser.endStatement();
  return statements.length === 1
    ? statements[0]
    : node('Statements', { statements });
}

function variableNames(parser, seen, reject) {
  const names = [];
  do {
    const start = parser.position;
    const variable = parser.expectName();
    const id = key(variable);
    if (
      !id ||
      seen.has(id) ||
      reservedWords.go.has(variable.toLowerCase()) ||
      goSpecificationEnd(parser)
    ) {
      reject();
    }
    seen.add(id);
    names.push({ start, variable });
  } while (parser.accept(','));
  return names;
}

function zeroArrays(parser, names, reject) {
  const statements = [];
  const bound = parser.next();
  if (
    bound.type !== 'number' ||
    !/^(?:0|[1-9][0-9]*)$/u.test(bound.value) ||
    Number(bound.value) > 2147483647
  ) {
    reject();
  }
  parser.expect(']');
  if (goSpecificationEnd(parser)) {
    reject();
  }
  const element = parser.expectName();
  if (!['int', 'float64', 'string'].includes(element)) {
    reject();
  }
  for (const { start, variable } of names) {
    checkArrayUses(parser, start, true);
    statements.push(
      arrayDeclaration(variable, element, Number(bound.value), [])
    );
  }
  return statements;
}

function scalarVariables(parser, names, reject) {
  const statements = [];
  const spelling = parser.is('=') ? '' : parser.expectName();
  const initialized = !goSpecificationEnd(parser) && parser.accept('=');
  // Literal lists are independent of evaluation order and scope.
  for (const [i, { variable }] of names.entries()) {
    let type = scalarTypes.get(spelling);
    let value;
    if (initialized) {
      if (i && (goSpecificationEnd(parser) || !parser.accept(','))) {
        reject();
      }
      value = parser.expression();
      type = scalarLiteralType(value, 'go', spelling);
    }
    if (!type) {
      reject();
    }
    value ??=
      type === 'real' ? { ...number(0), type } : { ...defaultValues[type] };
    statements.push(
      node('Declaration', { name: variable, type, value, mutable: true })
    );
  }
  return statements;
}

function fixedArrayStart(parser) {
  const offset = parser.is('var') ? 1 : 0;
  return (
    parser.peek(offset).type === 'name' &&
    parser.is(offset ? '=' : ':=', offset + 1) &&
    parser.is('[', offset + 2) &&
    parser.is(']', offset + 4) &&
    parser.is('{', offset + 6)
  );
}

// Go copies fixed arrays on assignment, calls and return. Only lower a
// fresh local whose uses cannot observe a switch to reference semantics.
function checkArrayUses(parser, start, declared) {
  const { tokens } = parser;
  const { line, value: variable } = tokens[start];
  const target = key(variable);
  const reject = () => {
    throw new SyntaxError('Expected an unaliased local Go array', line);
  };
  if (!target || reservedWords.go.has(variable.toLowerCase())) {
    reject();
  }
  const end = arrayScopeEnd(parser, declared);
  const uses = new Set();
  for (const [i, token] of tokens.entries()) {
    if (i === start || token.type !== 'name' || key(token.value) !== target) {
      continue;
    }
    if (i >= end || i < parser.position || token.value !== variable) {
      reject();
    }
    uses.add(arrayUse(tokens, i));
  }
  // Range takes a snapshot. Restrict it to arrays with no indexed writes.
  if (
    !uses.size ||
    uses.has(undefined) ||
    (uses.has('index') && uses.has('range'))
  ) {
    reject();
  }
}

function arrayScopeEnd({ tokens, position }, declared) {
  let depth = 0;
  for (let i = position; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === 'name' && token.value === 'func') {
      // Package variables are local to main in the translated program.
      if (declared && tokens[i + 1]?.value === 'main') {
        continue;
      }
      return i;
    }
    if (token.type === 'symbol') {
      depth += Number(token.value === '{') - Number(token.value === '}');
      if (depth < 0) {
        return i;
      }
    }
  }
  return tokens.length;
}

function arrayUse(tokens, i) {
  // Any use follows a declaration of at least six tokens.
  const at = (delta) => tokens[i + delta].value;
  if (at(1) === '[') {
    return 'index';
  }
  if (at(-2) === 'len' && at(-1) === '(' && at(1) === ')' && at(-3) !== '.') {
    return 'length';
  }
  if (
    at(-1) === 'range' &&
    at(-2) === ':=' &&
    at(-4) === ',' &&
    at(-5) === '_' &&
    at(-6) === 'for'
  ) {
    return 'range';
  }
  return undefined;
}

function fixedArrayElement(parser, element) {
  const token = parser.peek(parser.is('-') ? 1 : 0);
  const value = parser.expression();
  if (element === 'string' && value.kind === 'Text') {
    return value;
  }
  if (
    token.type === 'number' &&
    !/^0[0-9]/u.test(token.value) &&
    value.kind === 'Number' &&
    Number.isFinite(value.value)
  ) {
    if (
      element === 'int' &&
      value.type !== 'real' &&
      value.value >= -2147483648 &&
      value.value <= 2147483647
    ) {
      return value;
    }
    if (element === 'float64') {
      return { ...value, type: 'real' };
    }
  }
  throw new SyntaxError(
    'Expected a matching Go array literal element',
    token.line
  );
}

function fixedArray(parser) {
  const declared = parser.accept('var');
  const start = parser.position;
  const variable = parser.expectName();
  parser.expect(declared ? '=' : ':=');
  parser.expect('[');
  const { line, value: bound, type } = parser.next();
  if (
    (type !== 'symbol' || bound !== '...') &&
    (type !== 'number' ||
      !/^(?:0|[1-9][0-9]*)$/u.test(bound) ||
      Number(bound) > 2147483647)
  ) {
    throw new SyntaxError('Expected a Go array bound', line);
  }
  parser.expect(']');
  const element = parser.expectName();
  if (!['int', 'float64', 'string'].includes(element)) {
    throw new SyntaxError('Unsupported Go array element type', line);
  }
  parser.expect('{');
  const elements = [];
  parser.skipLineEnds();
  while (!parser.is('}')) {
    elements.push(fixedArrayElement(parser, element));
    if (!parser.accept(',')) {
      break;
    }
    parser.skipLineEnds();
  }
  parser.expect('}');
  parser.endStatement();
  checkArrayUses(parser, start, declared);
  const length = bound === '...' ? elements.length : Number(bound);
  if (elements.length > length) {
    throw new SyntaxError('Too many elements in Go array literal', line);
  }
  return arrayDeclaration(variable, element, length, elements);
}

// Keep zero padding proportional to the source even for a large bound.
function arrayDeclaration(variable, element, length, elements) {
  const type = sourceType(`[]${element}`);
  const declaration = (value) =>
    node('Declaration', { name: variable, type, value, mutable: true });
  if (elements.length === length) {
    return declaration(node('ArrayLiteral', { elements, type }));
  }
  const fill =
    element === 'string'
      ? text('')
      : element === 'float64'
        ? { ...number(0), type: 'real' }
        : number(0);
  const initial = declaration(
    node('NewArray', { length: number(length), fill, type })
  );
  if (!elements.length) {
    return initial;
  }
  const stores = elements.map((value, i) =>
    node('IndexAssignment', { name: variable, index: number(i), value })
  );
  return node('Statements', { statements: [initial, ...stores] });
}

const parser = (Base) =>
  class GoParser extends Base {
    statement() {
      const current = this.peek();
      if (fixedArrayStart(this)) {
        return fixedArray(this);
      }
      if (this.is('var')) {
        return variableSpecs(this) ?? super.statement();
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
      const leading = [];
      let tag;
      if (!this.is('{')) {
        tag = privateBindingName(this, 'utSwitch', this.position);
        leading.push(
          node('Declaration', {
            name: tag,
            value: this.expression(),
            mutable: false,
          })
        );
      }
      this.expect('{');
      this.skipSeparators();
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
          const condition = this.switchCondition(tag);
          cases.push({ condition, then: this.switchBody() });
        }
      }
      if (tag && !cases.length) {
        throw new SyntaxError('Expected a tagged Go switch case', token.line);
      }
      return this.switchBranches(cases, fallback, leading);
    }

    switchCondition(tag) {
      const match = () =>
        tag
          ? node('Binary', {
              operator: 'equal',
              left: name(tag),
              right: this.expression(),
            })
          : this.expression();
      let condition = match();
      while (this.accept(',')) {
        while (this.peek().type === 'newline') {
          this.next();
        }
        condition = node('Binary', {
          operator: 'or',
          left: condition,
          right: match(),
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

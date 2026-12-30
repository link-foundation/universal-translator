import { unpackCall } from './function-results.js';
import { bodyParameters, phpLambda } from './callbacks.js';
// How the shared parser reads Python type hints on parameters, results and
// assignments, which tell the meta type where one fits. (Arrow functions
// are read by the shared parser itself, see arrowFunctionDefinition in parser.js.)

import { withPythonDefaults } from './python-defaults.js';
import { privateBindingName } from './loop-parser.js';
import { neutralName, reservedWords } from './names.js';
import { block, name, node, number, walk } from '../meta/tree.js';
import { SyntaxError, tokenize } from './lexer.js';
import { goFillFunction } from './arrays.js';
import { sourceType } from './type-metadata.js';
import {
  conditionalBody,
  conditionalInvocation,
  functionType,
} from '../meta/callables.js';

// Built-in hints use shared types; application types retain their spelling.
const hintTypes = new Map([
  ['int', 'integer'],
  ['str', 'text'],
  ['bool', 'boolean'],
  ['None', 'nothing'],
  ['list[int]', 'array'],
  ['List[int]', 'array'],
  ['float', 'real'],
]);

export const hintType = (spelling) =>
  hintTypes.get(spelling) ?? (spelling ? `source:${spelling}` : undefined);

// Words that start a Python statement and may be followed by ":".
const pythonKeywords = new Set([
  'else',
  'elif',
  'try',
  'except',
  'finally',
  'with',
  'lambda',
  'class',
  'def',
]);

const compoundStatements = [
  'if',
  'while',
  'for',
  'def',
  'class',
  'try',
  'with',
  'async',
];

export const withFunctionForms = (Base) =>
  class extends withPythonDefaults(Base) {
    // A Python suite can contain several simple statements on one logical
    // line. endStatement consumes separators, including the final newline.
    inlineSuite() {
      const statements = [];
      do {
        if (this.is(';') || compoundStatements.some((word) => this.is(word))) {
          throw new SyntaxError(
            'Expected a simple statement',
            this.peek().line
          );
        }
        const item = this.item();
        statements.push(
          ...(item.kind === 'Statements' ? item.statements : [item])
        );
        this.skipSeparators();
      } while (
        this.tokens[this.position - 1].type !== 'newline' &&
        this.peek().type !== 'end'
      );
      return block(statements);
    }

    typeExpression() {
      if (this.syntax.id === 'python') {
        return this.typeHint();
      }
      if (this.syntax.id === 'typescript' && this.is('(')) {
        const closing = this.closingParenthesis(0);
        if (closing !== undefined && this.is('=>', closing + 1)) {
          const parameters = this.parameterList();
          this.expect('=>');
          return functionType(
            parameters.map(({ type }) => type ?? 'unknown'),
            this.typeExpression() ?? 'unknown'
          );
        }
      }
      return callbackType(this) ?? super.typeExpression();
    }

    expression(operand = false) {
      const start = this.position;
      const jsArrow = ['javascript', 'typescript'].includes(this.syntax.id);
      const prefix = prefixLambda(this) ?? arrowExpression(this, jsArrow);
      if (prefix) {
        return prefix;
      }
      const value = super.expression();
      const python = this.syntax.id === 'python';
      if (
        operand ||
        !(python || jsArrow || ['c', 'objc'].includes(this.syntax.id)) ||
        !this.accept(python ? 'if' : '?')
      ) {
        return value;
      }
      const branch = conditionalBranches(this, value, 0);
      return conditionalValue(this, start, branch);
    }

    returnStatement() {
      if (!hasConditionalReturn(this, 1)) {
        return super.returnStatement();
      }
      this.next();
      const result = conditionalReturn(this, 0);
      this.endStatement();
      return result;
    }

    arrowReturn() {
      return hasConditionalReturn(this, 0)
        ? conditionalReturn(this, 0)
        : node('Return', { value: this.expression() });
    }

    arrowLambda(wrapped, allowsBlock, arrow) {
      const parameters = wrapped
        ? this.parameterList()
        : [{ name: this.expectName() }];
      this.expect(arrow);
      if (allowsBlock && this.is('{')) {
        return this.lambdaBlock(parameters);
      }
      const result = this.arrowReturn();
      return result.kind === 'If'
        ? lambda('BlockLambda', parameters, block([result]))
        : lambda('Lambda', parameters, result.value);
    }

    lambdaBlock(formals, returnType, body = this.block()) {
      const parameters = bodyParameters(body, formals, this.syntax.id);
      const [statement] = body.statements;
      return body.statements.length === 1 &&
        statement.kind === 'Return' &&
        statement.value
        ? lambda('Lambda', parameters, statement.value, returnType)
        : lambda('BlockLambda', parameters, body, returnType);
    }

    declaration() {
      return listDeclaration(this) ?? super.declaration();
    }

    simpleStatement() {
      if (['go', 'rust'].includes(this.syntax.id) && this.is('const')) {
        return literalConstant(this);
      }
      if (isMultipleAssignment(this)) {
        return multipleAssignment(this);
      }
      return this.isAnnotatedAssignment()
        ? this.annotatedAssignment()
        : super.simpleStatement();
    }

    // A Python hint ends at ":", "=", "," or ")" outside brackets, so
    // `dict[str, int]` is read whole.
    typeHint() {
      const words = [];
      let depth = 0;
      while (!['newline', 'end'].includes(this.peek().type)) {
        if (
          depth === 0 &&
          [':', '=', ',', ')', ']'].some((stop) => this.is(stop))
        ) {
          break;
        }
        depth += this.is('[') ? 1 : this.is(']') ? -1 : 0;
        words.push(this.next().value);
      }
      return hintType(words.join(''));
    }

    // Python: name: hint [= value]
    isAnnotatedAssignment() {
      return (
        this.syntax.id === 'python' &&
        this.peek().type === 'name' &&
        !pythonKeywords.has(this.peek().value) &&
        this.is(':', 1)
      );
    }

    // `total: int = 0` assigns as `total = 0` does, with the hinted type;
    // a hint without a value (`total: int`) assigns nothing.
    annotatedAssignment() {
      const variable = this.next().value;
      this.expect(':');
      const type = this.typeHint();
      if (!this.accept('=')) {
        this.endStatement();
        return node('Statements', { statements: [] });
      }
      const value = this.expression();
      this.endStatement();
      return node('Assignment', {
        name: variable,
        operator: '=',
        value,
        ...(type ? { type } : {}),
      });
    }
  };

function listDeclaration(parser) {
  return startsListDeclaration(parser) ? multipleAssignment(parser) : undefined;
}

function startsListDeclaration(parser) {
  if (parser.syntax.id === 'rust') {
    return parser.is('let') && parser.is('(', 1);
  }
  return (
    ['javascript', 'typescript'].includes(parser.syntax.id) &&
    (parser.is('let') || parser.is('const')) &&
    parser.is('[', 1)
  );
}

function isMultipleAssignment(parser) {
  const offset = parser.syntax.id === 'python' && parser.is('(') ? 1 : 0;
  return (
    ['python', 'go'].includes(parser.syntax.id) &&
    parser.peek(offset).type === 'name' &&
    parser.is(',', offset + 1)
  );
}

// Require fresh names in declarations and no reads of the new bindings
// in their initializers. For ordinary Go writes require an earlier spelling.
const bindingKey = (variable) => neutralName(variable).replaceAll('-', '');

function firstBindingUses(tokens) {
  const first = new Map();
  tokens.forEach((token, index) => {
    if (token.type === 'name') {
      const key = bindingKey(token.value);
      if (!first.has(key)) {
        first.set(key, index);
      }
    }
  });
  return first;
}

function checkBindingTargets(parser, variables, targets, start, rhs, declares) {
  const first = (parser.bindingFirstUses ??= firstBindingUses(parser.tokens));
  const line = parser.tokens[start].line;
  for (const variable of variables) {
    const index = first.get(bindingKey(variable));
    if (declares && index < start) {
      throw new SyntaxError('Expected fresh declaration names', line);
    }
    if (
      !declares &&
      (index >= start || parser.tokens[index].value !== variable)
    ) {
      throw new SyntaxError('Expected existing Go assignment names', line);
    }
  }
  if (declares) {
    for (let index = rhs; index < parser.position; index += 1) {
      const token = parser.tokens[index];
      if (
        (token.type === 'name' && targets.has(bindingKey(token.value))) ||
        (['javascript', 'typescript'].includes(parser.syntax.id) &&
          (token.quote === '`' || token.value === 'eval'))
      ) {
        throw new SyntaxError('Declaration shadows an initializer name', line);
      }
    }
  }
}

function addTarget(targets, variable, id, line) {
  const key = id === 'python' ? neutralName(variable) : bindingKey(variable);
  if (
    !/^[a-zA-Z_][a-zA-Z_0-9]*$/u.test(variable) ||
    !key ||
    (id === 'python' && variable === '__debug__') ||
    (['javascript', 'typescript'].includes(id) &&
      ['eval', 'arguments'].includes(variable)) ||
    targets.has(key) ||
    reservedWords[id].has(variable.toLowerCase())
  ) {
    throw new SyntaxError('Expected distinct assignment names', line);
  }
  targets.add(key);
}

function listTargets(parser, keyword, close) {
  const { id } = parser.syntax;
  const targets = new Set();
  const bindings = [];
  do {
    const line = parser.peek().line;
    const mutable =
      id === 'rust' ? Boolean(parser.accept('mut')) : keyword !== 'const';
    const temp = privateBindingName(parser, 'utAssignment', parser.position);
    const variable =
      id === 'rust' && !mutable
        ? constantName(parser, line)
        : parser.expectName();
    addTarget(targets, variable, id, line);
    bindings.push({ variable, mutable, temp });
  } while (parser.accept(',') && !(close && parser.is(close)));
  if (close) {
    parser.expect(close);
    if (bindings.length < 2) {
      throw new SyntaxError('Expected multiple bindings', parser.peek().line);
    }
  }
  return { targets, bindings };
}

// A leading parenthesis can also group just the first operand in a,b=(x),y.
function listValues(parser, bindings, delimiter) {
  const closing = parser.closingParenthesis(0);
  const wrapped =
    delimiter ||
    (parser.syntax.id === 'python' &&
    closing !== undefined &&
    returnBoundary(parser, closing + 1)
      ? '('
      : undefined);
  if (wrapped) {
    parser.expect(wrapped);
  }
  const captures = bindings.map(({ temp }, index) => {
    if (index > 0) {
      parser.expect(',');
    }
    return node('Declaration', {
      name: temp,
      value: parser.expression(),
      mutable: false,
    });
  });
  if (wrapped) {
    parser.accept(',');
    parser.expect(wrapped === '(' ? ')' : ']');
  }
  return captures;
}

// Capture all right-hand sides before rebinding any target. Only accept
// explicit equal-length lists with distinct simple bindings on the left.
function multipleAssignment(parser) {
  const language = parser.syntax.id;
  const start = parser.position;
  const keyword = startsListDeclaration(parser)
    ? parser.next().value
    : undefined;
  const delimiter = keyword ? parser.next().value : undefined;
  const grouped = delimiter || (language === 'python' && parser.accept('('));
  const close = grouped ? (delimiter === '[' ? ']' : ')') : undefined;
  const { bindings, targets } = listTargets(parser, keyword, close);
  const short = language === 'go' && parser.accept(':=');
  if (!short) {
    parser.expect('=');
  }
  const declares = Boolean(keyword || short);
  const rhs = parser.position;
  const packed = unpackCall(parser, bindings.length, returnBoundary);
  const captures = packed ? [packed] : listValues(parser, bindings, delimiter);
  if (language !== 'python') {
    checkBindingTargets(
      parser,
      bindings.map(({ variable }) => variable),
      targets,
      start,
      rhs,
      declares
    );
  }
  if (language === 'rust') {
    parser.expect(';');
  } else {
    parser.endStatement();
  }
  const writes = bindings.map(({ variable, mutable, temp }, index) => {
    const value = packed
      ? node('Index', { array: name(packed.name), index: number(index) })
      : name(temp);
    return declares
      ? node('Declaration', { name: variable, mutable, value })
      : node('Assignment', { name: variable, operator: '=', value });
  });
  return node('Statements', { statements: [...captures, ...writes] });
}

function lambda(kind, parameters, body, returnType) {
  const hints = parameters.map(({ type }) => type ?? '');
  return node(kind, {
    parameters: parameters.map(({ name }) => name),
    ...(hints.some(Boolean) ? { parameterTypes: hints } : {}),
    ...(returnType ? { returnType } : {}),
    body,
  });
}

function dartBlockLambda(parser, closing) {
  return (
    parser.syntax.id === 'dart' &&
    closing !== undefined &&
    parser.is('{', closing + 1)
  );
}

function startsAnonymousFunction(parser, jsArrow) {
  const keyword = jsArrow ? 'function' : { kotlin: 'fun' }[parser.syntax.id];
  return keyword && parser.is(keyword) && parser.is('(', 1);
}

function arrowExpression(parser, jsArrow) {
  const closing = parser.closingParenthesis(0);
  if (dartBlockLambda(parser, closing)) {
    return parser.lambdaBlock(parser.parameterList());
  }
  const julia = parser.syntax.id === 'julia';
  const arrow = julia ? '->' : '=>';
  const wrapped = closing !== undefined && parser.is(arrow, closing + 1);
  const plain = parser.peek().type === 'name' && parser.is(arrow, 1);
  if (startsAnonymousFunction(parser, jsArrow)) {
    parser.next();
    const parameters = parser.parameterList();
    const returnType = parser.accept(':') ? parser.typeExpression() : undefined;
    return parser.lambdaBlock(parameters, returnType);
  }
  if (
    ((jsArrow || julia) && (wrapped || plain)) ||
    (['csharp', 'scala', 'dart'].includes(parser.syntax.id) && wrapped)
  ) {
    return parser.arrowLambda(wrapped, jsArrow, arrow);
  }
  return undefined;
}

function pythonLambda(parser) {
  const parameters = [];
  while (!parser.is(':')) {
    parameters.push(parser.expectName());
    if (!parser.accept(',')) {
      break;
    }
  }
  parser.expect(':');
  return node('Lambda', { parameters, body: parser.expression() });
}

function returnBoundary(parser, offset) {
  return (
    ['newline', 'end', 'dedent', 'comment'].includes(
      parser.peek(offset).type
    ) ||
    parser.is(';', offset) ||
    parser.is('}', offset)
  );
}

function hasConditionalReturn(parser, start) {
  if (!['javascript', 'typescript', 'python'].includes(parser.syntax.id)) {
    return false;
  }
  const marker = parser.syntax.id === 'python' ? 'if' : '?';
  for (let offset = start; !returnBoundary(parser, offset); offset += 1) {
    if (parser.is(marker, offset)) {
      return true;
    }
  }
  return false;
}

function checkConditionalValue(parser) {
  if (
    (parser.syntax.id === 'python' && parser.is('lambda')) ||
    parser.is('if') ||
    parser.is('else')
  ) {
    throw new SyntaxError(
      'Expected a conditional expression operand',
      parser.peek().line
    );
  }
}

// A conditional return must evaluate the test first and just one arm.
// A nested conditional on the right becomes an elif, preserving its order.
function conditionalReturn(parser, depth) {
  if (depth > 32) {
    throw new SyntaxError(
      'Conditional return is nested too deeply',
      parser.peek().line
    );
  }
  checkConditionalValue(parser);
  const closing = parser.closingParenthesis(0);
  const python = parser.syntax.id === 'python';
  if (
    closing !== undefined &&
    (returnBoundary(parser, closing + 1) ||
      parser.is(')', closing + 1) ||
      (!python && parser.is(':', closing + 1)))
  ) {
    parser.expect('(');
    const inner = conditionalReturn(parser, depth + 1);
    parser.expect(')');
    return inner;
  }
  const first = parser.expression(true);
  if (!parser.accept(python ? 'if' : '?')) {
    return node('Return', { value: first });
  }
  return conditionalBranches(parser, first, depth);
}

function conditionalBranches(parser, first, depth) {
  const python = parser.syntax.id === 'python';
  checkConditionalValue(parser);
  const condition = python ? parser.expression(true) : first;
  const result = python
    ? (conditionalInvocation(first) ?? node('Return', { value: first }))
    : conditionalReturn(parser, depth + 1);
  parser.expect(python ? 'else' : ':');
  const other = conditionalReturn(parser, depth + 1);
  return node('If', {
    condition,
    then: block([result]),
    otherwise: other.kind === 'If' ? other : block([other]),
  });
}

// A condition inside a larger expression cannot be hoisted over earlier
// operands. Invoke a zero-argument block at the original evaluation point.
// Avoid scope-sensitive constructs that a new call frame could change.
export function conditionalValue(parser, start, branch) {
  walk(branch, (item) => {
    const reference = item.kind === 'Name' ? item.name : item.callee;
    if (typeof reference !== 'string') {
      return;
    }
    const head = reference.split(/[. ]/u, 1)[0];
    if (
      head === 'eval' ||
      head === 'arguments' ||
      (parser.syntax.id === 'python' &&
        ['locals', 'vars', 'super', 'exec', 'None'].includes(head)) ||
      reservedWords[parser.syntax.id].has(head)
    ) {
      throw new SyntaxError(
        'Unsupported name in conditional expression',
        parser.tokens[start].line
      );
    }
  });
  return node('Invoke', {
    target: lambda('BlockLambda', [], block([branch])),
    arguments: [],
  });
}

// Names such as import and package can be ordinary Rust receivers.
export function importKeyword(language, name) {
  if (['rust', 'rattle'].includes(language)) {
    return name === 'use';
  }
  return [
    'import',
    'using',
    'package',
    'use',
    'require',
    'require_once',
    'require_relative',
  ].includes(name);
}

// Keep absolute dotted imports in the same metadata as single modules.
// Validate the whole statement before letting the generic import reader
// collect it, since that reader treats everything up to the newline as text.
export function isFromImport(parser) {
  if (parser.peek(2).value === 'import') {
    return true;
  }
  if (parser.syntax.id !== 'python' || !parser.is('.', 2)) {
    return false;
  }
  let offset = 1;
  const identifier = () => {
    const token = parser.peek(offset++);
    return (
      token.type === 'name' &&
      !reservedWords.python.has(token.value.toLowerCase())
    );
  };
  if (!identifier()) {
    return false;
  }
  while (parser.is('.', offset)) {
    offset++;
    if (!identifier()) {
      return false;
    }
  }
  if (!parser.is('import', offset++)) {
    return false;
  }
  if (parser.is('*', offset)) {
    offset++;
  } else {
    for (;;) {
      if (!identifier()) {
        return false;
      }
      if (parser.is('as', offset)) {
        offset++;
        if (!identifier()) {
          return false;
        }
      }
      if (!parser.is(',', offset)) {
        break;
      }
      offset++;
    }
  }
  return (
    parser.is(';', offset) ||
    ['newline', 'end'].includes(parser.peek(offset).type)
  );
}

// Limit const declarations to scalar literals. Rust requires an explicit
// type and a terminator. Go can infer a type and insert the semicolon.
function literalConstant(parser) {
  const { line } = parser.next();
  if (parser.syntax.id === 'go' && parser.accept('(')) {
    return goConstants(parser);
  }
  const variable = constantName(parser, line);
  const { type, value } = constantValue(parser);
  if (parser.syntax.id === 'rust') {
    parser.expect(';');
  } else {
    parser.endStatement();
  }
  return node('Declaration', { name: variable, type, value, mutable: false });
}

function constantName(parser, line) {
  const variable = parser.expectName();
  const constants = (parser.literalConstants ??= new Map());
  if (
    variable === '_' ||
    reservedWords[parser.syntax.id].has(variable.toLowerCase()) ||
    constants.has(variable)
  ) {
    throw new SyntaxError('Expected a fresh constant name', line);
  }
  constants.set(variable, line);
  return variable;
}

function constantValue(parser, grouped = false) {
  const { line } = parser.peek();
  const id = parser.syntax.id;
  const rust = id === 'rust';
  if (rust) {
    parser.expect(':');
  }
  const spelling =
    rust && parser.accept('&')
      ? `&${parser.expectName()}`
      : parser.is('=') && !rust
        ? undefined
        : parser.expectName();
  if (grouped && parser.peek().line !== line) {
    throw new SyntaxError('Expected "=" after Go constant type', line);
  }
  parser.expect('=');
  const value = parser.expression();
  if (
    grouped &&
    value.kind === 'Name' &&
    value.name === 'iota' &&
    (!spelling || spelling === 'int')
  ) {
    return { type: 'integer', iota: true };
  }
  const type = scalarLiteralType(value, id, spelling);
  if (!type) {
    throw new SyntaxError('Expected a matching scalar constant literal', line);
  }
  return { type, value };
}

// The lexer skips newlines inside parentheses. Go inserts a semicolon
// after a name or literal at the end of a physical line, even in a group.
export function goSpecificationEnd(parser) {
  const previous = parser.tokens[parser.position - 1];
  const line = previous.line + previous.value.split('\n').length - 1;
  return (
    parser.is(')') ||
    parser.is(';') ||
    parser.peek().line > line ||
    (parser.peek().type === 'comment' && !parser.peek().block)
  );
}

function goConstants(parser) {
  const statements = [];
  let previous;
  let index = 0;
  let usesIota = false;
  while (!parser.accept(')')) {
    if (parser.peek().type === 'comment') {
      statements.push(parser.item());
      continue;
    }
    const { line } = parser.peek();
    const variable = constantName(parser, line);
    // An omitted initializer repeats the previous expression, with iota
    // evaluated at this declaration's index, not its previous value.
    if (!goSpecificationEnd(parser)) {
      previous = constantValue(parser, true);
    }
    if (!previous || !goSpecificationEnd(parser)) {
      throw new SyntaxError('Expected a Go constant specification', line);
    }
    usesIota ||= previous.iota;
    const value = previous.iota ? number(index) : { ...previous.value };
    statements.push(
      node('Declaration', {
        name: variable,
        type: previous.type,
        value,
        mutable: false,
      })
    );
    index += 1;
    parser.accept(';');
  }
  if (
    usesIota &&
    parser.tokens.some(
      (token, i) =>
        token.type === 'name' &&
        token.value === 'iota' &&
        parser.tokens[i - 1]?.value !== '='
    )
  ) {
    throw new SyntaxError('Unsupported Go iota binding', parser.peek().line);
  }
  parser.endStatement();
  return node('Statements', { statements });
}

export function scalarLiteralType(value, id, spelling) {
  const go = id === 'go';
  const matches = (word) => spelling === word || (go && !spelling);
  if (value.kind === 'Boolean' && matches('bool')) {
    return 'boolean';
  }
  if (
    value.kind === 'Text' &&
    !value.rustCharacter &&
    matches(go ? 'string' : '&str')
  ) {
    return 'text';
  }
  if (value.kind !== 'Number' || !Number.isFinite(value.value)) {
    return undefined;
  }
  if (value.type === 'real') {
    return matches(go ? 'float64' : 'f64') ? 'real' : undefined;
  }
  return integerLiteralType(value.value, go, spelling);
}

function integerLiteralType(value, go, spelling) {
  const signed = go
    ? !spelling || spelling === 'int'
    : ['i32', 'i64', 'isize'].includes(spelling);
  const unsigned = !go && ['u32', 'u64', 'usize'].includes(spelling);
  return ((signed && value >= -2147483648) || (unsigned && value >= 0)) &&
    value <= 2147483647
    ? 'integer'
    : undefined;
}

function invokedConditional(parser) {
  const { line } = parser.peek();
  const cpp = parser.syntax.id === 'cpp';
  if (cpp) {
    parser.expect('[');
    parser.expect('=');
    parser.expect(']');
  } else {
    parser.expect('func');
  }
  const parameters = parser.parameterList();
  if (cpp) {
    parser.expect('->');
  }
  const spelling = parser.expectName();
  const supported = cpp
    ? ['int', 'double', 'bool', 'void']
    : ['int', 'float64', 'bool', 'string'];
  if (!supported.includes(spelling)) {
    throw new SyntaxError('Unsupported conditional function result', line);
  }
  const closure = parser.lambdaBlock(parameters, sourceType(spelling));
  if (parameters.length || closure.kind === 'Lambda') {
    return closure;
  }
  if (
    !conditionalBody(closure) ||
    !parser.is(')') ||
    !parser.is('(', 1) ||
    !parser.is(')', 2)
  ) {
    throw new SyntaxError('Expected an immediately invoked conditional', line);
  }
  return closure;
}

function rustConditional(parser, depth) {
  if (depth > 32) {
    throw new SyntaxError(
      'Conditional expression is nested too deeply',
      parser.peek().line
    );
  }
  parser.expect('if');
  const condition = parser.expression();
  const arm = () => {
    parser.expect('{');
    const result = parser.is('if')
      ? rustConditional(parser, depth + 1)
      : node('Return', { value: parser.expression() });
    parser.expect('}');
    return block([result]);
  };
  const then = arm();
  parser.expect('else');
  const otherwise = parser.is('if')
    ? rustConditional(parser, depth + 1)
    : arm();
  return node('If', { condition, then, otherwise });
}

function startsConditionalLambda(parser) {
  return (
    (parser.syntax.id === 'go' &&
      parser.is('func') &&
      parser.is('(', 1) &&
      parser.is(')', 2) &&
      parser.is('{', 4)) ||
    (parser.syntax.id === 'cpp' && parser.is('[') && parser.is('=', 1))
  );
}

// The Rust writer snapshots each captured Rc in a shadowing binding.
// Keep only identity clones. A renamed or computed value changes the closure.
function ownedClosure(parser) {
  const prefix = ['std', '::', 'rc', '::', 'Rc', '::', 'new', '(', 'move'];
  const nested = parser.is('{');
  // Prefix and postfix updates also use blocks, sometimes with a let.
  // Leave the cursor untouched until the entire Rc prefix matches.
  let offset = 0;
  if (nested) {
    offset++;
    for (;;) {
      while (parser.peek(offset).type === 'newline' || parser.is(';', offset)) {
        offset++;
      }
      if (!parser.is('let', offset)) {
        break;
      }
      const identifier = parser.peek(offset + 1);
      const clone = ['=', identifier.value, '.', 'clone', '(', ')', ';'];
      if (
        identifier.type !== 'name' ||
        !clone.every((token, i) => parser.is(token, offset + 2 + i))
      ) {
        return undefined;
      }
      offset += 2 + clone.length;
    }
  }
  if (!prefix.every((token, i) => parser.is(token, offset + i))) {
    return undefined;
  }
  parser.position += offset + prefix.length;
  const closure = rustLambda(parser);
  parser.expect(')');
  if (nested) {
    while (parser.peek().type === 'newline') {
      parser.next();
    }
    parser.expect('}');
  }
  return closure;
}

function groovyLambda(parser) {
  parser.expect('{');
  const parameters = [];
  if (!parser.is('->')) {
    do {
      parameters.push({ name: parser.expectName() });
    } while (parser.accept(','));
  }
  parser.expect('->');
  const body = block(parser.items(() => parser.is('}')));
  parser.expect('}');
  return parser.lambdaBlock(parameters, undefined, body);
}

function procLiteral(parser) {
  const crystal = parser.syntax.id === 'crystal';
  if (
    (parser.syntax.id === 'ruby' ||
      (crystal && (parser.is('(', 1) || parser.is('{', 1)))) &&
    parser.accept('->')
  ) {
    const params = crystal && parser.is('{') ? [] : parser.parameterList();
    if (crystal && params.some((p) => !p.type)) {
      throw new SyntaxError(
        'Expected typed Crystal proc parameters',
        parser.peek().line
      );
    }
    parser.expect('{');
    const body = parser.expression();
    parser.expect('}');
    return lambda('Lambda', params, body);
  }
  return undefined;
}

function scriptLambda(parser) {
  if (parser.syntax.id === 'groovy' && parser.is('{')) {
    return groovyLambda(parser);
  }
  if (parser.syntax.id === 'swift' && parser.is('(', 1) && parser.accept('{')) {
    const parameters = parser.parameterList();
    parser.expect('->');
    const result = sourceType(parser.expectName());
    parser.expect('in');
    const body = block(parser.items(() => parser.is('}')));
    parser.expect('}');
    return parser.lambdaBlock(parameters, result, body);
  }
  if (['ruby', 'crystal'].includes(parser.syntax.id)) {
    return procLiteral(parser);
  }
  if (
    parser.syntax.id === 'php' &&
    parser.is('(', 1) &&
    parser.accept('function')
  ) {
    return phpLambda(parser);
  }
  if (
    parser.syntax.id === 'perl' &&
    parser.is('{', 1) &&
    parser.accept('sub')
  ) {
    return parser.lambdaBlock([]);
  }
  return undefined;
}

function goFilledArray(parser) {
  if (!parser.is('utN', 2) || !parser.is('utV', 5)) {
    return undefined;
  }
  const element = parser.peek(6).value;
  if (!['float64', 'int', 'string'].includes(element)) {
    return undefined;
  }
  const expected = tokenize(goFillFunction(element), parser.syntax).filter(
    ({ type }) => !['newline', 'end'].includes(type)
  );
  if (
    !expected.every(({ value }, i) => parser.is(value, i)) ||
    !parser.is('(', expected.length)
  ) {
    return undefined;
  }
  parser.position += expected.length + 1;
  const length = parser.expression();
  parser.expect(',');
  const fill = parser.expression();
  parser.expect(')');
  const type =
    element === 'float64'
      ? 'array<real>'
      : element === 'string'
        ? 'array<text>'
        : 'array';
  return node('NewArray', { length, fill, type });
}

function startsClosure(parser) {
  return (
    ['lua', 'r'].includes(parser.syntax.id) &&
    parser.is('function') &&
    parser.is('(', 1)
  );
}

function startsNimProc(parser) {
  return parser.syntax.id === 'nim' && parser.is('(') && parser.is('proc', 1);
}

function nimSignature(parser) {
  parser.expect('(');
  parser.expect('proc');
  const parameters = parser.parameterList();
  const result = parser.accept(':') ? parser.typeExpression() : 'nothing';
  for (const token of ['{', '.', 'closure', '.', '}']) {
    parser.expect(token);
  }
  return { parameters, result };
}

function goLambda(parser) {
  const filled = goFilledArray(parser);
  if (filled) {
    return filled;
  }
  parser.next();
  const parameters = parser.parameterList();
  const result = parser.is('{') ? undefined : parser.typeExpression();
  return parser.lambdaBlock(parameters, result);
}

function prefixLambda(parser) {
  if (startsNimProc(parser)) {
    const { parameters, result } = nimSignature(parser);
    const closure = parser.lambdaBlock(parameters, result);
    parser.expect(')');
    return closure;
  }
  if (startsClosure(parser)) {
    parser.next();
    const result = parser.lambdaBlock(parser.parameterList());
    if (parser.syntax.id === 'lua') {
      parser.expect('end');
    }
    return result;
  }
  if (startsConditionalLambda(parser)) {
    return invokedConditional(parser);
  }
  if (parser.syntax.id === 'go' && parser.is('func')) {
    return goLambda(parser);
  }
  if (parser.syntax.id === 'rust' && parser.is('if')) {
    return conditionalValue(
      parser,
      parser.position,
      rustConditional(parser, 0)
    );
  }
  if (parser.syntax.id === 'python' && parser.accept('lambda')) {
    return pythonLambda(parser);
  }
  return closureExpression(parser);
}

function closureExpression(parser) {
  if (
    parser.syntax.id === 'rattle' &&
    !parser.syntax.preserveBorrows &&
    parser.is('move') &&
    (parser.is('|', 1) || parser.is('||', 1))
  ) {
    parser.next();
    return rustLambda(parser);
  }
  if (parser.syntax.id !== 'rust') {
    return scriptLambda(parser);
  }
  return parser.is('|') || parser.is('||')
    ? rustLambda(parser)
    : ownedClosure(parser);
}

function rustLambda(parser) {
  const parameters = rustClosureParameters(parser);
  const result = parser.accept('->') ? rustClosureType(parser) : undefined;
  if (parser.is('{')) {
    return rustClosureBlock(parser, parameters, result);
  }
  if (result) {
    throw new SyntaxError('Expected a Rust closure block', parser.peek().line);
  }
  if (['return', 'break', 'continue', '_'].some((word) => parser.is(word))) {
    throw new SyntaxError(
      'Expected a Rust closure expression',
      parser.peek().line
    );
  }
  return lambda('Lambda', parameters, parser.expression());
}

function rustClosureParameters(parser) {
  const parameters = [];
  if (!parser.accept('||')) {
    parser.expect('|');
    const seen = new Set();
    do {
      const { line } = parser.peek();
      const identifier = parser.expectName();
      const key = neutralName(identifier).replaceAll('-', '');
      if (
        !key ||
        seen.has(key) ||
        reservedWords.rust.has(identifier.toLowerCase())
      ) {
        throw new SyntaxError(
          'Expected distinct Rust closure parameters',
          line
        );
      }
      seen.add(key);
      const type = parser.accept(':') ? rustClosureType(parser) : undefined;
      parameters.push({ name: identifier, type });
    } while (parser.accept(',') && !parser.is('|'));
    parser.expect('|');
  }
  return parameters;
}

function rustClosureType(parser) {
  const { line } = parser.peek();
  const spelling = parser.expectName();
  if (
    !['i32', 'i64', 'usize', 'isize', 'u32', 'u64', 'f64', 'bool'].includes(
      spelling
    )
  ) {
    throw new SyntaxError('Unsupported Rust closure type', line);
  }
  return sourceType(spelling);
}

// A mutable capture requires Rust's FnMut semantics. Keep writes outside
// this subset, including attempts to assign to an immutable parameter.
function rustClosureBlock(parser, parameters, result) {
  const { line } = parser.peek();
  const closure = parser.lambdaBlock(parameters, result);
  walk(closure, ({ kind }) => {
    if (kind.endsWith('Assignment') || ['Break', 'Continue'].includes(kind)) {
      throw new SyntaxError('Unsupported Rust closure statement', line);
    }
  });
  return closure;
}

// Native callback types have a parenthesized argument list of their own.
// Recognize the scalar forms without consuming the outer parameter separator.
const callbackScalars = {
  go: ['int', 'float64', 'bool'],
  rust: ['i64', 'f64', 'bool'],
  rattle: ['i64', 'f64', 'bool'],
  swift: ['Int', 'Double', 'Bool', 'String'],
  scala: ['Long', 'Int', 'Double', 'Boolean', 'String'],
  kotlin: ['Long', 'Int', 'Double', 'Boolean', 'String'],
};

function callbackPrefix(parser) {
  switch (parser.syntax.id) {
    case 'rattle':
      if (parser.syntax.preserveBorrows) {
        return undefined;
      }
      return parser.is('fn') ? ['fn', '('] : ['impl', 'Fn', '('];
    case 'rust':
      return ['std', '::', 'rc', '::', 'Rc', '<', 'dyn', 'Fn', '('];
    case 'go':
      return ['func', '('];
    case 'kotlin':
    case 'scala':
      return ['('];
    case 'swift':
      return parser.is('@') ? ['@', 'escaping', '('] : ['('];
    default:
      return undefined;
  }
}

function callbackType(parser) {
  if (startsNimProc(parser)) {
    const { parameters, result } = nimSignature(parser);
    parser.expect(')');
    return functionType(
      parameters.map(({ type }) => type ?? 'unknown'),
      result ?? 'unknown'
    );
  }
  const prefix = callbackPrefix(parser);
  if (!prefix?.every((token, i) => parser.is(token, i))) {
    return undefined;
  }
  const scalar = (index) => {
    const types = callbackScalars[parser.syntax.id];
    return (
      parser.peek(index).type === 'name' &&
      types.includes(parser.peek(index).value)
    );
  };
  let index = prefix.length;
  const args = [];
  if (!parser.is(')', index)) {
    for (;;) {
      if (!scalar(index)) {
        return undefined;
      }
      args.push(sourceType(parser.peek(index++).value));
      if (!parser.is(',', index)) {
        break;
      }
      index++;
    }
  }
  if (!parser.is(')', index++)) {
    return undefined;
  }
  // Go and Rattle both permit a procedure signature with no result.
  if (
    ['go', 'rattle'].includes(parser.syntax.id) &&
    [',', ')', '{', '='].some((token) => parser.is(token, index))
  ) {
    parser.position += index;
    return functionType(args, 'nothing');
  }
  return callbackResult(parser, args, index, scalar);
}

const callbackUnits = { swift: 'Void', scala: 'Unit', kotlin: 'Unit' };

function callbackResult(parser, args, position, scalar) {
  const { id } = parser.syntax;
  const rust = id === 'rust';
  let index = position;
  if (id !== 'go' && !parser.is(id === 'scala' ? '=>' : '->', index++)) {
    return undefined;
  }
  let result;
  if (
    scalar(index) ||
    (callbackUnits[id] && parser.is(callbackUnits[id], index))
  ) {
    result = sourceType(parser.peek(index++).value);
  } else if (
    (rust || id === 'rattle') &&
    parser.is('(', index) &&
    parser.is(')', index + 1)
  ) {
    result = 'nothing';
    index += 2;
  } else {
    return undefined;
  }
  if (rust && !parser.is('>', index++)) {
    return undefined;
  }
  parser.position += index;
  return functionType(args, result);
}

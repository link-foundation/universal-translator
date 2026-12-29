import { recordBinary } from '../translation/concrete-syntax.js';
import { regexLiteral } from './regex-operations.js';
import {
  bodyParameters,
  callbackPrimary,
  qualifiedCallbackType,
  sigiled,
} from './callbacks.js';
import {
  beginResults,
  finishResults,
  resultValue,
  resultType,
} from './function-results.js';
import { checkRestBody, restParameter } from './variadic.js';
import { SyntaxError } from './lexer.js';
import { block, name, node, number, text } from '../meta/tree.js';
import { dialects } from './dialects/index.js';
import { operatorComments, rattleIndex, withArrays } from './array-parser.js';
import {
  assignmentSymbols,
  controlBody,
  doWhileStatement,
  isInfiniteLoop,
  rubyLoopMethod,
  stepOperators,
  withLoops,
} from './loop-parser.js';
import { readLoopControl } from './loop-control.js';
import {
  importKeyword,
  isFromImport,
  withFunctionForms,
} from './function-forms.js';
import {
  arithmeticOperator,
  binaryLevels,
  negateLiteral,
  numberLiteral,
} from './numbers.js';
import {
  castExpression,
  operatorOffset,
  rustPower,
  rattlePostfix,
} from './rust-power-parser.js';
import { leftPower, powerSymbol } from './power.js';
import { withEvaluationParser } from './evaluation-parser.js';
import {
  rejectCArrayParameterSize,
  typeDepth,
  typeHeadLength,
  withAnnotations,
} from './annotations.js';
import { javaThrowsEnd, withExceptionParser } from './exception-parser.js';
import {
  questionSuffix,
  propertyAssignment,
  nativeUpdate,
} from './question-parser.js';
import { withObjpakParser } from './objpak-reader.js';
import { withQueryParser } from './query-parser.js';
import { readProgram } from './source-parser.js';
import { builtinTemplate, parseTextLiteral } from './parse-text-literal.js';
import { prefixType, sourceType } from './type-metadata.js';
import {
  cppDirectInitializer,
  cppListInitializer,
  cppStringInitializer,
  cppTemplateArguments,
  declarationTypeFields,
  defaultCppString,
  isCppFixedArray,
  isCppTemplateDeclaration,
  readCppDirectInitializer,
  readCppInitializerList,
  readCppStringCopy,
  readCppStringInitializer,
  recordCppBinding,
  withCppValueScope,
} from './cpp-library.js';
import { computedArray } from './arrays.js';
import { callTypes, parameterBinding } from './rattle-types.js';
import {
  isNamespaceOrClass,
  readClass,
  readRustRecord,
} from './record-parser.js';
import {
  arrowLanguages,
  modifiers,
  FunctionParser,
  calleeName,
  postfixCall,
} from './function-parser.js';

// Recursive-descent parser driven by the language descriptions in
// languages.js. It produces the meta tree described in meta.js, keeping the
// surface concepts (calls, imports, classes) that later rule layers
// interpret. The parser never decides what a program means.

const typeWords = new Set([
  'int',
  'long',
  'short',
  'char',
  'void',
  'bool',
  'boolean',
  'double',
  'float',
  'string',
  'String',
  'var',
  'auto',
  'const',
  'unsigned',
  'signed',
  'std',
]);
const doWhileLanguages = new Set([
  'c',
  'cpp',
  'csharp',
  'java',
  'javascript',
  'typescript',
]);
function negateOperand(operand) {
  return operand.kind === 'Number'
    ? { ...operand, value: negateLiteral(operand.value) }
    : node('Unary', { operator: 'negate', operand });
}
export function parseProgram(source, syntax) {
  return readProgram(source, syntax, parserFor);
}

// Dialects extend the shared parser and retain its expression and token helpers.
const dialectParsers = new Map();
export function parserFor(syntax) {
  const extend = dialects[syntax.id]?.parser;
  if (!extend) {
    return Parser;
  }
  if (!dialectParsers.has(syntax.id)) {
    dialectParsers.set(syntax.id, extend(Parser));
  }
  return dialectParsers.get(syntax.id);
}

const quotedZigName = (syntax, token) =>
  syntax.id === 'zig' && token.type === 'name' && token.quote;

const keyword = (syntax, token) =>
  token.type === 'name' && !sigiled(token) && !quotedZigName(syntax, token)
    ? token.value
    : '';

class BaseParser extends FunctionParser {
  constructor(tokens, syntax) {
    super();
    this.tokens = tokens;
    this.position = 0;
    this.syntax = syntax;
    this.cppValueScopes = [];
    // Word operators such as Nim's mod and div, or Pascal's <>, join the
    // shared symbols of their level.
    const { remainder, integerDivide, and, or, equal, notEqual } =
      syntax.operators;
    const extra = {
      remainder,
      divide: integerDivide,
      and,
      or,
      equal,
      notEqual,
    };
    this.levels = binaryLevels(syntax).map((level) =>
      Object.fromEntries(
        Object.entries(level).map(([operator, shared]) => {
          // Fortran joins text with //, which divides elsewhere.
          const surfaces = shared.filter(
            (surface) => surface !== syntax.operators.concatenate
          );
          return [
            operator,
            extra[operator] && !surfaces.includes(extra[operator])
              ? [...surfaces, extra[operator]]
              : surfaces,
          ];
        })
      )
    );
  }

  // ---- token helpers ----
  peek(offset = 0) {
    return this.tokens[
      Math.min(this.position + offset, this.tokens.length - 1)
    ];
  }
  // Reading past the end is a syntax error, so no loop runs on forever.
  next() {
    if (this.position >= this.tokens.length) {
      throw new SyntaxError('Unexpected end of program', this.peek().line);
    }
    return this.tokens[this.position++];
  }
  is(value, offset = 0) {
    const token = this.peek(offset);
    if (
      sigiled(token) ||
      quotedZigName(this.syntax, token) ||
      (this.syntax.id === 'sql' && token.quote)
    ) {
      return false;
    }
    if (token.type === 'name' && this.syntax.caseInsensitive) {
      return token.value.toLowerCase() === String(value).toLowerCase();
    }
    return (
      (token.type === 'symbol' || token.type === 'name') &&
      token.value === value
    );
  }
  accept(value) {
    if (this.is(value)) {
      return this.next();
    }
    return undefined;
  }
  expect(value) {
    const token = this.accept(value);
    if (!token) {
      throw new SyntaxError(
        `Expected "${value}" but found "${this.peek().value || this.peek().type}"`,
        this.peek().line
      );
    }
    return token;
  }
  expectName() {
    const token = this.next();
    if (token.type !== 'name') {
      throw new SyntaxError(
        `Expected a name but found "${token.value}"`,
        token.line
      );
    }
    return token.value;
  }
  skipNewlines() {
    while (this.peek().type === 'newline') {
      this.next();
    }
  }
  skipSeparators() {
    while (this.peek().type === 'newline' || this.is(';')) {
      this.next();
    }
  }
  endStatement() {
    if (this.accept(';') || this.peek().type === 'newline') {
      this.skipSeparators();
      return;
    }
    if (
      this.peek().trailing ||
      this.is('}') ||
      this.peek().type === 'end' ||
      this.peek().type === 'dedent' ||
      this.is('end')
    ) {
      return;
    }
    throw new SyntaxError(
      `Unexpected "${this.peek().value}" after statement`,
      this.peek().line
    );
  }

  // ---- program structure ----
  program() {
    const items = this.items(() => this.peek().type === 'end');
    return node('SourceProgram', { language: this.syntax.id, items });
  }

  items(done) {
    return withCppValueScope(this, [], (scope) => this.readItems(done, scope));
  }

  readItems(done, scope) {
    const items = [];
    this.skipSeparators();
    while (!done()) {
      // Concrete syntax: empty lines between two items are kept.
      const blank = this.blankLinesBefore();
      if (blank && items.length) {
        items.push(node('Blank', { lines: blank }));
      }
      // A C-style loop that is not a counting loop becomes several statements.
      const item = this.item();
      recordCppBinding(scope, item);
      items.push(...(item.kind === 'Statements' ? item.statements : [item]));
      this.skipSeparators();
    }
    return items;
  }

  // Empty lines right before the current token.
  blankLinesBefore() {
    const skipped = (token) =>
      ['indent', 'dedent', ';'].includes(token.value) ||
      ['indent', 'dedent'].includes(token.type);
    let index = this.position - 1;
    while (index >= 0 && skipped(this.tokens[index])) {
      index -= 1;
    }
    const token = this.tokens[index];
    return token?.type === 'newline' ? (token.blank ?? 0) : 0;
  }

  item() {
    const token = this.peek();
    if (token.type === 'comment') {
      this.next();
      return node('Comment', {
        text: token.value,
        ...(token.trailing ? { trailing: token.trailing } : {}),
        ...(token.block ? { block: true } : {}),
      });
    }
    if (token.type === 'directive') {
      this.next();
      return node('Import', { text: token.value });
    }
    if (this.isImportStart(token)) {
      return this.importStatement();
    }
    if (
      this.syntax.id === 'rust' &&
      (this.is('struct') || (this.is('pub') && this.is('struct', 1)))
    ) {
      return readRustRecord(this);
    }
    if (isNamespaceOrClass(this, modifiers)) {
      return readClass(this, modifiers);
    }
    const announcement = this.announcementLength();
    if (announcement) {
      // `int male(int index);` only announces a function defined later.
      this.position += announcement;
      return node('Statements', { statements: [] });
    }
    if (this.isFunctionStart()) {
      return this.functionDefinition();
    }
    if (this.isArrowFunctionStart()) {
      return this.arrowFunctionDefinition();
    }
    if (this.isStaticMethodStart()) {
      return this.staticMethodDefinition();
    }
    return this.statement();
  }

  assignmentFollows() {
    if (this.syntax.id === 'd' && this.is('~=', 1)) {
      return true;
    }
    return [...assignmentSymbols, this.syntax.assignment].some(
      (symbol) => symbol && this.is(symbol, 1)
    );
  }

  // Import lines: `import`, `using`, `package`, `use`, `require`,
  // `require_once`, Rust `mod name;` and Python `from module import a`.
  isImportStart(token) {
    if (token.type !== 'name') {
      return false;
    }
    if (this.is('(', 1)) {
      return this.syntax.id === 'go' && token.value === 'import';
    }
    if (token.value === 'from') {
      return isFromImport(this);
    }
    if (token.value === 'extern' && this.syntax.id === 'rust') {
      return (
        this.is('crate', 1) &&
        this.peek(2).type === 'name' &&
        this.is(';', 3) &&
        this.peek(3).line === token.line
      );
    }
    if (token.value === 'mod') {
      return this.peek(1).type === 'name' && this.is(';', 2);
    }
    return (
      importKeyword(this.syntax.id, token.value) &&
      !this.assignmentFollows() &&
      ![':=', ',', '['].some((symbol) => this.is(symbol, 1))
    );
  }

  // Newlines inside parentheses are implicit in the token stream. Go
  // still inserts a semicolon after each import path at a line break.
  goImports() {
    this.position += 2;
    const statements = [];
    while (!this.accept(')')) {
      if (this.peek().type === 'comment') {
        statements.push(this.item());
        continue;
      }
      const path = this.next();
      if (
        path.type !== 'text' ||
        (!this.accept(';') && !this.is(')') && this.peek().line === path.line)
      ) {
        throw new SyntaxError(
          'Expected a Go import path on its own line',
          path.line
        );
      }
      statements.push(node('Import', { text: `import "${path.value}"` }));
    }
    this.endStatement();
    return node('Statements', { statements });
  }

  importStatement() {
    if (this.syntax.id === 'go' && this.is('(', 1)) {
      return this.goImports();
    }
    const parts = [];
    let line = this.peek().line;
    let bindings = false;
    while (
      this.peek().type !== 'end' &&
      !this.is(';') &&
      (bindings ||
        (this.peek().type !== 'newline' && this.peek().line === line))
    ) {
      const token = this.next();
      if (token.type === 'newline') {
        continue;
      }
      if (parts[0] === 'import' && arrowLanguages.has(this.syntax.id)) {
        bindings = token.value === '{' || (bindings && token.value !== '}');
      }
      line = token.line;
      parts.push(token.type === 'text' ? `"${token.value}"` : token.value);
    }
    this.endStatement();
    return node('Import', {
      text: parts.join(' ').replace(/ \. /g, '.').replace(/ :: /g, '::'),
    });
  }

  // The name of a function, and the return type written before it.
  functionHead() {
    if (this.syntax.functionForm === 'assigned') {
      const functionName = this.expectName();
      this.expect(this.syntax.assignment);
      this.expect('function');
      return { functionName };
    }
    if (this.syntax.functionKeyword) {
      this.expect(this.syntax.functionKeyword);
      return { functionName: this.expectName() };
    }
    // Callable results have their own parameter list before the function name.
    const head = ['cpp', 'd', 'dart'].includes(this.syntax.id)
      ? typeHeadLength(this)
      : 0;
    const words = [];
    while (words.length < head || !this.is('(')) {
      words.push(this.next().value);
    }
    const functionName = words.pop();
    return {
      functionName,
      returnType: words.length
        ? prefixType(this.syntax.id, words.join(' '))
        : undefined,
    };
  }
  functionDefinition() {
    while (modifiers.has(this.peek().value)) {
      this.next();
    }
    const { functionName, returnType: declared } = this.functionHead();
    let returnType = declared;
    if (this.syntax.preserveBorrows) {
      this.skipNewlines();
    }
    // Ruby and Perl may leave out the parentheses of a parameter list.
    const rest = restParameter(this, functionName);
    const parameters = rest ?? (this.is('(') ? this.parameterList() : []);
    const enclosing = beginResults(this);
    if (
      this.accept('->') ||
      (this.syntax.returnArrow && this.accept(this.syntax.returnArrow))
    ) {
      returnType = resultType(this, functionName);
    } else if (this.syntax.typed === 'suffix' && !this.is('{')) {
      returnType = resultType(this);
    }
    // Scala: def name(...): Type = { ... }
    if (this.syntax.bodyAfter && this.syntax.blocks !== 'indentation') {
      this.accept(this.syntax.bodyAfter);
    }
    this.position += javaThrowsEnd(this, 0) ?? 0;
    const bodyStart = this.position;
    const body =
      this.syntax.id === 'cpp'
        ? withCppValueScope(
            this,
            [
              functionName,
              ...parameters.map(({ name: parameter }) => parameter),
            ],
            () => this.block()
          )
        : this.block();
    this.closeKeywordBlock();
    rejectCArrayParameterSize(this, parameters, body);
    checkRestBody(this, rest, bodyStart, body);
    finishResults(this, enclosing, functionName, parameters, body);
    return node('Function', {
      name: functionName,
      parameters: bodyParameters(body, parameters, this.syntax.id),
      returnType,
      body,
    });
  }

  referenceAnnotation() {
    if (this.syntax.id === 'swift') {
      return this.accept('inout');
    }
    if (this.syntax.id === 'nim') {
      return this.accept('var');
    }
    if (
      this.syntax.id === 'rust' &&
      this.is('&') &&
      this.is('mut', 1) &&
      this.is('Vec', 2)
    ) {
      this.position += 2;
      return true;
    }
    return false;
  }

  parameterPrefix() {
    if (this.syntax.preserveBorrows) {
      return this.accept('mut');
    }
    if (this.syntax.id === 'swift' && this.peek(1).type === 'name') {
      this.next(); // argument label such as "_"
    } else if (this.syntax.id === 'rust') {
      this.accept('mut');
    }
    return false;
  }

  annotatedParameter() {
    const legacyInout = this.syntax.id === 'swift' && this.is('inout');
    const mutable = this.parameterPrefix();
    const phpReference = this.syntax.id === 'php' && this.accept('&');
    const binding = parameterBinding(this);
    const annotated = this.accept(':');
    if (annotated && this.syntax.id === 'python') {
      return this.finishParameter(this.pythonParameter(binding.name));
    }
    const byReference =
      legacyInout || phpReference || (annotated && this.referenceAnnotation());
    const annotation = annotated ? this.typeExpression() : undefined;
    const type =
      this.syntax.id === 'crystal' && annotation === 'source:Int64'
        ? 'integer'
        : annotation;
    return this.finishParameter({
      ...binding,
      type,
      ...(mutable && { mutable }),
      ...(byReference ? { passing: 'mutable-reference' } : {}),
    });
  }

  parameterList() {
    this.expect('(');
    const parameters = [];
    const pendingNames = [];
    while (!this.is(')')) {
      if (this.syntax.typed === 'prefix') {
        const words = [];
        while (!this.is(',') && !this.is(')')) {
          words.push(this.next().value);
        }
        const parameterName = words.pop();
        parameters.push({
          name: parameterName,
          type: sourceType(words.join(' ')),
        });
      } else if (this.syntax.typed === 'suffix') {
        pendingNames.push(this.expectName());
        if (!this.is(',') && !this.is(')')) {
          const type = this.typeExpression();
          for (const pending of pendingNames.splice(0)) {
            parameters.push({ name: pending, type });
          }
        }
      } else {
        parameters.push(this.annotatedParameter());
      }
      if (!this.accept(',')) {
        break;
      }
    }
    this.expect(')');
    return parameters;
  }

  preserveType(words) {
    return (
      words.some((word) => ['(', 'mut', '*'].includes(word)) ||
      words.includes("'static") ||
      (words.length === 1 && words[0] === 'String') ||
      (words[0] === '&' && words.some((w) => w === '[' || w === 'Vec'))
    );
  }

  typeExpression() {
    const words = [];
    let parens = 0;
    let depth = 0;
    while (true) {
      const token = this.peek();
      depth += typeDepth(token.value);
      if (
        depth === 0 &&
        parens === 0 &&
        (token.type === 'newline' ||
          ['{', '=', '=>', ',', ')', ';'].includes(token.value))
      ) {
        break;
      }
      if (token.type === 'end') {
        break;
      }
      if (this.syntax.preserveBorrows) {
        if (token.value === '(') {
          parens++;
        }
        if (token.value === ')') {
          parens--;
        }
      }
      words.push(this.next().value);
    }
    return this.declaredType(words);
  }

  declaredType(words) {
    if (
      this.syntax.id === 'rattle' &&
      words.length === 1 &&
      words[0] !== 'String' &&
      /^[A-Z]/u.test(words[0])
    ) {
      return `source:${words[0]}`;
    }
    if (this.syntax.preserveBorrows && this.preserveType(words)) {
      return `source:${words.join(' ')}`;
    }
    return sourceType(words.join(' '));
  }

  // ---- blocks ----
  block() {
    if (this.syntax.blocks === 'braces') {
      this.skipNewlines();
      this.expect('{');
      const statements = this.items(() => this.is('}'));
      this.expect('}');
      return block(statements);
    }
    if (this.syntax.blocks === 'indentation') {
      // Nim: proc name(...): Type = <indented body>
      if (!(this.syntax.bodyAfter && this.accept(this.syntax.bodyAfter))) {
        this.expect(':');
      }
      this.skipComments();
      if (
        this.syntax.id === 'python' &&
        !['newline', 'end'].includes(this.peek().type)
      ) {
        return this.inlineSuite();
      }
      if (this.peek().type !== 'newline') {
        throw new SyntaxError(
          'Expected a new line after ":"',
          this.peek().line
        );
      }
      this.skipSeparators();
      if (this.next().type !== 'indent') {
        throw new SyntaxError('Expected an indented block', this.peek().line);
      }
      const statements = this.items(
        () => this.peek().type === 'dedent' || this.peek().type === 'end'
      );
      this.next();
      return block(statements);
    }
    // Keyword-delimited blocks (Ruby, Lua) stop at end / else / elsif.
    this.accept('then');
    this.accept('do');
    const statements = this.items(() => this.is('end') || startsElse(this));
    return block(statements);
  }

  skipComments() {
    while (this.peek().type === 'comment') {
      this.next();
    }
  }

  closeKeywordBlock() {
    if (this.syntax.blocks === 'end') {
      this.expect('end');
    }
  }

  // ---- statements ----
  statement() {
    const token = this.peek();
    if (token.type === 'inlineText') {
      this.next();
      return node('Print', { value: text(token.value), newline: false });
    }
    const word = keyword(this.syntax, token);
    const action = readLoopControl(this, word);
    if (action) {
      return node('LoopControl', { action });
    }
    if (isInfiniteLoop(this, word)) {
      this.next();
      return node('While', {
        condition: node('Boolean', { value: true }),
        body: this.block(),
      });
    }
    const keywords = {
      if: () => this.ifStatement(),
      while: () => this.whileStatement(),
      do: () =>
        doWhileLanguages.has(this.syntax.id)
          ? doWhileStatement(this)
          : this.simpleStatement(),
      for: () => this.forStatement(),
      return: () => this.returnStatement(),
      echo: () => this.echoStatement(),
    };
    if (word && Object.hasOwn(keywords, word)) {
      return keywords[word]();
    }
    if (word === 'foreach' && this.syntax.forEach?.startsWith('foreach')) {
      return this.foreachStatement();
    }
    const rubyLoop = rubyLoopMethod(this);
    if (rubyLoop) {
      return this.rubyLoop(rubyLoop);
    }
    if (word && this.syntax.declarations.includes(word)) {
      return this.declaration();
    }
    if (this.syntax.typed === 'prefix' && this.isTypedDeclaration()) {
      return this.typedDeclaration();
    }
    return this.simpleStatement();
  }

  returnStatement() {
    this.next();
    // R leaves a function without a value by calling `return(invisible())`
    // (or `return()`, which prints NULL at the top level).
    const empty = ['(', ')'];
    const invisible = ['(', 'invisible', '(', ')', ')'];
    // An empty parameter list can also start a returned arrow function.
    const forms = this.syntax.id === 'r' ? [invisible, empty] : [empty];
    const bare = forms.find(
      (tokens) =>
        !['=>', '->'].includes(this.peek(tokens.length).value) &&
        tokens.every((value, offset) => this.peek(offset).value === value)
    );
    if (bare) {
      for (let index = 0; index < bare.length; index += 1) {
        this.next();
      }
      this.endStatement();
      return node('Return', { value: undefined });
    }
    const value = this.isStatementEnd() ? undefined : resultValue(this);
    this.endStatement();
    return node('Return', { value });
  }

  isStatementEnd() {
    const token = this.peek();
    return (
      token.type === 'newline' ||
      token.type === 'end' ||
      this.is(';') ||
      this.is('}') ||
      token.type === 'dedent'
    );
  }

  isTypedDeclaration() {
    const offset = typeHeadLength(this);
    if (cppDirectInitializer(this, offset)) {
      return true;
    }
    return (
      offset >= 2 &&
      this.peek(offset - 1).type === 'name' &&
      (this.is('=', offset) ||
        this.is(';', offset) ||
        cppListInitializer(this, offset) ||
        cppStringInitializer(this, offset)) &&
      (typeWords.has(this.peek().value) ||
        this.peek(1).type === 'name' ||
        this.is('<', 1) ||
        qualifiedCallbackType(this) ||
        (this.syntax.id === 'java' && this.is('[', 1) && this.is(']', 2)))
    );
  }

  typedDeclaration() {
    const head = typeHeadLength(this);
    const directString = cppStringInitializer(this, head);
    const direct = !directString && cppDirectInitializer(this, head);
    const fixedArray = isCppFixedArray(this);
    const words = Array.from({ length: head }, () => this.next().value);
    const variable = words.pop();
    const type = prefixType(this.syntax.id, words.join(' '));
    let value;
    if (directString) {
      value = readCppStringInitializer(this);
    } else if (direct) {
      value = readCppDirectInitializer(this);
    } else if (isCppTemplateDeclaration(this.syntax, words) && this.is('{')) {
      value = readCppInitializerList(this, true);
    } else if (this.accept('=')) {
      value =
        isCppTemplateDeclaration(this.syntax, words) && this.is('{')
          ? readCppInitializerList(this)
          : (readCppStringCopy(this, words) ?? this.expression());
    }
    this.endStatement();
    return node('Declaration', {
      name: variable,
      ...declarationTypeFields(this.syntax, words, type, value),
      ...(direct ? { cppType: `source:${words.join(' ')}` } : {}),
      ...(fixedArray ? { cppFixedArray: true } : {}),
      value: value ?? defaultCppString(this.syntax, words),
      mutable: !words.includes('const'),
    });
  }

  declaration() {
    if (this.syntax.parameters === 'unpacked' && this.is('(', 1)) {
      return this.unpackedParameters();
    }
    const keyword = this.next().value;
    const mutable = this.accept('mut')
      ? true
      : !['const', 'val', 'let'].includes(keyword) ||
        arrowLanguages.has(this.syntax.id);
    const writable = keyword !== 'const' && mutable;
    const first = this.declarator(writable);
    if (!arrowLanguages.has(this.syntax.id) || !this.is(',')) {
      this.endStatement();
      // A single declaration owns the keyword and statement terminator.
      // Return a fresh node so the concrete parser records the entire rule.
      return { ...first };
    }
    const statements = [first];
    const names = new Set([first.name]);
    while (this.accept(',')) {
      this.skipNewlines();
      const next = this.declarator(writable);
      if (keyword !== 'var' && names.has(next.name)) {
        throw new SyntaxError(
          'Duplicate lexical declaration',
          this.peek().line
        );
      }
      statements.push(next);
      names.add(next.name);
    }
    if (keyword === 'const' && statements.some((item) => !item.value)) {
      throw new SyntaxError(
        'Expected a constant initializer',
        this.peek().line
      );
    }
    this.endStatement();
    return node('Statements', { statements });
  }

  declarator(mutable) {
    const variable = this.expectName();
    let type;
    if (this.accept(':') || (this.syntax.typed === 'suffix' && !this.is('='))) {
      type = this.typeExpression();
    }
    let value;
    if (this.accept('=')) {
      if (this.syntax.preserveBorrows || arrowLanguages.has(this.syntax.id)) {
        this.skipNewlines();
      }
      value = this.expression();
    }
    return node('Declaration', { name: variable, type, value, mutable });
  }

  // Perl passes arguments in @_; a function names them by unpacking it.
  unpackedParameters() {
    this.next();
    this.expect('(');
    const names = [this.expectName()];
    while (this.accept(',')) {
      names.push(this.expectName());
    }
    this.expect(')');
    this.expect('=');
    this.expect('@');
    this.expect('_');
    this.endStatement();
    return node('Parameters', { names });
  }

  simpleStatement() {
    if (this.peek().type === 'name' && this.is(':=', 1)) {
      return this.shortDeclaration();
    }
    if ((this.is('++') || this.is('--')) && this.peek(1).type === 'name') {
      return this.prefixStep();
    }
    if (this.peek().type === 'name' && this.assignmentFollows()) {
      return this.assignment();
    }
    const command = this.readCommandCall();
    if (command) {
      return command;
    }
    const expression = questionSuffix(this, this.expression());
    if (expression.kind === 'RattleUpdate') {
      this.endStatement();
      return { ...expression, kind: 'RattleStore' };
    }
    if (this.accept('=')) {
      return propertyAssignment(this, expression);
    }
    // Build the statement here so its source span starts at the expression.
    const terminated = this.endExpressionStatement(expression);
    if (this.syntax.id === 'rust' && !terminated && this.is('}')) {
      return node('Return', { value: expression, implicit: true });
    }
    return node('Evaluate', { expression });
  }

  endExpressionStatement(expression) {
    const terminated = this.is(';');
    if (
      terminated ||
      !['RattleBlock', 'RattleMatch'].includes(expression.kind)
    ) {
      this.endStatement();
    }
    return terminated;
  }

  // Go: name := value
  shortDeclaration() {
    const variable = this.next().value;
    this.next();
    const value = this.expression();
    this.endStatement();
    return node('Declaration', { name: variable, value, mutable: true });
  }

  // ++name and --name
  prefixStep() {
    const operator = stepOperators[this.next().value];
    const variable = this.next().value;
    this.endStatement();
    return node('Assignment', { name: variable, operator, value: number(1) });
  }

  // name = value, name += value, name++ ...
  assignment() {
    const variable = this.next().value;
    const written = this.next().value;
    const { operator, value } = this.assignmentValue(written);
    this.endStatement();
    if (this.syntax.id === 'd' && written === '~=') {
      if (value.kind !== 'ArrayLiteral' || value.elements.length !== 1) {
        throw new SyntaxError(
          'Expected a singleton array after ~=',
          this.peek().line
        );
      }
      return node('ArrayAppend', {
        array: name(variable),
        value: value.elements[0],
      });
    }
    return node('Assignment', { name: variable, operator, value });
  }

  echoStatement() {
    this.next();
    const values = [this.expression()];
    while (this.accept(',')) {
      values.push(this.expression());
    }
    this.endStatement();
    return node('Evaluate', {
      expression: node('Call', { callee: 'echo', arguments: values }),
    });
  }

  condition() {
    // In Dart the outer parentheses belong to if/while. Only a nested
    // expression can begin an anonymous function with a block body.
    if (this.syntax.id === 'dart') {
      this.expect('(');
      const test = this.expression();
      this.expect(')');
      return test;
    }
    const value = this.expression();
    if (this.syntax.blocks === 'end') {
      this.accept('then');
      this.accept('do');
    }
    return value;
  }

  ifStatement() {
    this.next();
    const condition = this.condition();
    const then = controlBody(this);
    let otherwise;
    this.skipBlankLinesBeforeElse();
    const elseIf = this.syntax.id === 'python' ? 'elif' : this.syntax.elseIf;
    if (elseIf && this.is(elseIf)) {
      otherwise = this.ifStatementAfterKeyword();
      return node('If', { condition, then, otherwise });
    }
    if (this.accept('else')) {
      if (this.is('if')) {
        otherwise = this.ifStatement();
        return node('If', { condition, then, otherwise });
      }
      otherwise = controlBody(this);
      // Elixir nests an if inside else in place of an else-if keyword.
      if (
        this.syntax.id === 'elixir' &&
        otherwise.statements?.length === 1 &&
        otherwise.statements[0].kind === 'If'
      ) {
        [otherwise] = otherwise.statements;
      }
    }
    this.closeKeywordBlock();
    return node('If', { condition, then, otherwise });
  }

  ifStatementAfterKeyword() {
    return this.ifStatement();
  }

  skipBlankLinesBeforeElse() {
    let offset = 0;
    while (this.peek(offset).type === 'newline') {
      offset += 1;
    }
    if (startsElse(this, offset)) {
      this.position += offset;
    }
  }

  // ---- expressions ----
  expression() {
    if (!this.syntax.preserveBorrows) {
      return this.binary(0);
    }
    const start = this.is('..') || this.is('..=') ? undefined : this.binary(0);
    const inclusive = Boolean(this.accept('..='));
    if (!inclusive && !this.accept('..')) {
      return nativeUpdate(this, start);
    }
    const open =
      !inclusive && [')', ']', '}', ';', ','].some((token) => this.is(token));
    return node('RattleRange', {
      ...(start && { start }),
      inclusive,
      ...(!open && { end: this.binary(0) }),
    });
  }

  additive() {
    return this.binary(this.syntax.id === 'cpp' ? 5 : 4);
  }

  binaryOperator(level) {
    const token = this.peek(operatorOffset(this));
    return Object.entries(this.levels[level]).find(
      ([, surfaces]) =>
        !quotedZigName(this.syntax, token) &&
        surfaces.includes(token.value) &&
        (token.type === 'symbol' || token.type === 'name')
    );
  }

  binary(level) {
    if (level === this.levels.length) {
      return castExpression(this);
    }
    const start = this.position;
    let left = this.binary(level + 1);
    while (true) {
      recordBinary(this, start, left);
      const operator = this.binaryOperator(level);
      if (!operator) {
        // Text joins, such as PHP's "." and a custom standard's words.
        const concatenate = this.syntax.operators.concatenate;
        if (level === 4 && concatenate && this.accept(concatenate)) {
          left = node('Binary', {
            operator: 'concatenate',
            left,
            right: this.binary(level + 1),
          });
          continue;
        }
        if (
          level === 4 &&
          this.peek().value === '<<' &&
          this.syntax.id !== 'cpp'
        ) {
          this.next();
          const right = this.binary(level + 1);
          left = node('Binary', { operator: 'stream', left, right });
          continue;
        }
        return left;
      }
      const before = operatorComments(this, 'beforeOperator');
      const token = this.peek();
      if (token.value === '..' && this.syntax.id !== 'lua') {
        return left;
      }
      this.next();
      const after = operatorComments(this, 'afterOperator');
      if (token.value === '..') {
        // Lua's ".." joins text, numbers included. It binds looser than +
        // and -, to the right: "a" .. 1 + 2 is "a3".
        const right = this.binary(level);
        return node('Binary', { operator: 'concatenate', left, right });
      }
      const right = this.binary(level + 1);
      // `/` is true division or integer division, depending on the language.
      const meaning = arithmeticOperator(this.syntax, token.value, operator[0]);
      left = node('Binary', {
        operator: meaning,
        ...before,
        ...after,
        left,
        right,
        ...(meaning === 'floorDivide' && token.value === '/'
          ? { slashDivision: true }
          : {}),
      });
    }
  }

  unary() {
    if (this.accept('-')) {
      return negateOperand(this.unary());
    }
    if (
      this.accept('!') ||
      this.accept('not') ||
      this.accept(this.syntax.operators.not)
    ) {
      return node('Unary', { operator: 'not', operand: this.unary() });
    }
    // Read the legacy 32-bit truncation spelling ~~(a / b).
    if (this.is('~') && this.is('~', 1)) {
      this.position += 2;
      return node('Call', { callee: '~~', arguments: [this.unary()] });
    }
    return this.powerExpression();
  }

  powerExpression() {
    const id = this.syntax.id;
    let left = this.postfix();
    const power = powerSymbol(id);
    if (!power) {
      return left;
    }
    if (power !== '**' && id !== 'r' && this.is('**')) {
      throw new SyntaxError(
        `Expected "${power}" for exponentiation in ${id}`,
        this.peek().line
      );
    }
    while (this.accept(power) || (id === 'r' && this.accept('**'))) {
      const right = this.exponent(id);
      left = node('Binary', { operator: 'power', left, right });
      if (!leftPower(id)) {
        break;
      }
    }
    return left;
  }

  exponent(id) {
    if (leftPower(id)) {
      return this.accept('-') ? negateOperand(this.postfix()) : this.postfix();
    }
    if (id !== 'ada') {
      return this.unary();
    }
    const right = this.postfix();
    if (this.is('**')) {
      throw new SyntaxError(
        'Parenthesize chained powers in ada',
        this.peek().line
      );
    }
    return right;
  }

  genericItem(target, start) {
    const typeArguments = callTypes(this);
    const item = node('RattleGenericCall', { target, typeArguments });
    while (this.is('::') && this.peek(1).type === 'name') {
      this.next();
      (item.members ??= []).push(this.expectName());
    }
    const before = this.tokens[start - 1]?.value;
    if (
      this.is('{') &&
      target.kind === 'Name' &&
      !['if', 'while', 'match', 'in'].includes(before)
    ) {
      return this.recordFields({ genericPath: item });
    }
    if (this.is('(')) {
      item.arguments = this.callArguments();
    }
    return item;
  }

  genericCallFollows() {
    const open = this.is('<', 1) || this.is('<<', 1);
    return this.syntax.preserveBorrows && this.is('::') && open;
  }

  memberFollows() {
    return (
      ((this.is('.') && this.syntax.operators.concatenate !== '.') ||
        this.is('::') ||
        (this.syntax.id === 'php' && this.is('->'))) &&
      this.peek(1).type === 'name'
    );
  }

  computedIndex(array) {
    if (this.syntax.preserveBorrows) {
      return rattleIndex(this, array);
    }
    const index = this.expression();
    this.expect(']');
    return node('Index', { array, index });
  }

  indexFollows(kind) {
    if (this.syntax.preserveBorrows) {
      return (
        ['Name', 'Method', 'RattleInvocation'].includes(kind) ||
        computedArray(kind)
      );
    }
    return this.syntax.id === 'cpp' && ['Call', 'Index'].includes(kind);
  }

  postfix() {
    const start = this.position;
    let expression = this.primary();
    while (true) {
      const end = this.position;
      let offset = 0;
      while (this.peek(offset).type === 'newline') {
        offset += 1;
      }
      if (this.syntax.blocks === 'braces' && this.is('.', offset)) {
        this.position += offset;
      }
      if (this.indexFollows(expression.kind) && this.accept('[')) {
        expression = this.computedIndex(expression);
        continue;
      }
      const postfix = rattlePostfix(this, expression);
      if (postfix) {
        expression = postfix;
        continue;
      }
      if (this.memberFollows()) {
        expression = this.postfixMember(start, end, expression);
        continue;
      }
      if (
        this.syntax.id === 'perl' &&
        ['Call', 'Invoke'].includes(expression.kind) &&
        this.is('(', 1)
      ) {
        this.accept('->');
      }
      if (this.genericCallFollows()) {
        expression = this.genericItem(expression, start);
        continue;
      }
      const typeArguments = cppTemplateArguments(this, expression);
      if (this.is('(')) {
        expression = postfixCall(this, expression, typeArguments);
        continue;
      }
      if (this.isTextCall(expression)) {
        expression = node('Call', {
          callee: calleeName(expression),
          arguments: [this.textLiteral(this.next())],
        });
        continue;
      }
      return expression;
    }
  }

  postfixMember(start, end, expression) {
    const power = rustPower(this, start, end, expression);
    if (power) {
      return power;
    }
    const separator = this.next().value.replace('->', '.');
    const member = this.next().value;
    // Preserve the receiver and borrow in native method calls.
    if (
      this.syntax.preserveBorrows &&
      separator === '.' &&
      this.is('(') &&
      (['clone', 'len'].includes(member) || this.is('&', 1))
    ) {
      return node('RattleMethodCall', {
        receiver: expression,
        method: member,
        arguments: this.callArguments(),
      });
    }
    if (
      expression.kind !== 'Name' ||
      (separator === '.' && this.genericCallFollows())
    ) {
      return node('Method', { receiver: expression, name: member });
    }
    return name(`${calleeName(expression)}${separator}${member}`);
  }

  // The arguments of a call, from its "(" to its ")".
  callArguments() {
    this.expect('(');
    const values = [];
    while (!this.is(')')) {
      // The inout parameter already carries the passing convention.
      if (this.syntax.id === 'swift') {
        this.accept('&');
      }
      // Where "=" compares (Pascal, Ada, Visual Basic), `f(a = b)`
      // passes a truth value, not a named argument. Swift and Dart label an
      // argument with ":", print(x, terminator: "").
      if (
        this.peek().type === 'name' &&
        ((this.syntax.operators.equal !== '=' && this.is('=', 1)) ||
          (['swift', 'dart'].includes(this.syntax.id) && this.is(':', 1)))
      ) {
        const label = this.next().value;
        this.next();
        values.push(
          node('NamedArgument', { name: label, value: this.expression() })
        );
      } else {
        values.push(this.expression());
      }
      if (!this.accept(',')) {
        break;
      }
    }
    this.expect(')');
    return values;
  }

  // Lua: a call with one text argument needs no parentheses, f "x".
  isTextCall(expression) {
    return (
      this.syntax.id === 'lua' &&
      expression.kind === 'Name' &&
      this.peek().type === 'text' &&
      this.peek().line === this.tokens[this.position - 1].line
    );
  }

  primary() {
    const callback = callbackPrimary(this);
    if (callback) {
      return callback;
    }
    const token = this.next();
    switch (token.type) {
      case 'number':
        return numberLiteral(token.value, this.syntax.id, token.rustSuffix);
      case 'regex':
        return regexLiteral(token);
      case 'text':
        return this.textLiteral(token);
      case 'name':
        if (sigiled(token) || quotedZigName(this.syntax, token)) {
          return name(token.value);
        }
        {
          const template = builtinTemplate(this, token.value);
          if (template) {
            return template;
          }
        }
        for (const value of [true, false]) {
          const spellings = [String(value), this.syntax.words?.[value]];
          if (spellings.includes(token.value)) {
            return node('Boolean', { value });
          }
        }
        return name(token.value);
      case 'symbol':
        if (token.value === '(') {
          const inner = this.expression();
          this.expect(')');
          return inner;
        }
        break;
      default:
        break;
    }
    throw new SyntaxError(
      `Unexpected "${token.value || token.type}" in expression`,
      token.line
    );
  }

  textLiteral(token) {
    return parseTextLiteral(token, this);
  }
}

// Language dialects inherit the shared statement and expression rules.
const Parser = withObjpakParser(
  withQueryParser(
    withExceptionParser(
      withAnnotations(
        withFunctionForms(
          withLoops(withArrays(withEvaluationParser(BaseParser)))
        )
      )
    )
  )
);

const elseWords = ['else', 'elif', 'elsif', 'elseif'];
const startsElse = (parser, offset = 0) =>
  [...elseWords, parser.syntax.elseIf ?? 'else'].some((word) =>
    parser.is(word, offset)
  );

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
import { checkRestBody, restArguments, restParameter } from './variadic.js';
import { readLookup } from './sqlite-lookup.js';
import { readReduction } from './real-reductions.js';
// Recursive-descent parser driven by the language descriptions in
// languages.js. It produces the meta tree described in meta.js, keeping the
// surface concepts (calls, imports, classes) that later rule layers
// interpret. The parser never decides what a program means.

import { SyntaxError } from './lexer.js';
import { block, name, node, number, text } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { dialects } from './dialects/index.js';
import { withArrays } from './array-parser.js';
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
import { isFromImport, withFunctionForms } from './function-forms.js';
import {
  arithmeticOperator,
  binaryLevels,
  negateLiteral,
  numberLiteral,
} from './numbers.js';
import { powerSymbol } from './power.js';
import { withEvaluationParser } from './evaluation-parser.js';
import {
  prototypeLength,
  rejectCArrayParameterSize,
  typeDepth,
  typeHeadLength,
  withAnnotations,
} from './annotations.js';
import { javaThrowsEnd, withExceptionParser } from './exception-parser.js';
import { questionSuffix, propertyAssignment } from './question-parser.js';
import { withObjpakParser } from './objpak-reader.js';
import { withQueryParser } from './query-parser.js';
import { parseSource } from './source-parser.js';
import { builtinTemplate, parseTextLiteral } from './parse-text-literal.js';
import { prefixType, sourceType } from './type-metadata.js';
import {
  cppDirectInitializer,
  cppListInitializer,
  cppStringPointerArgument,
  cppStringInitializer,
  cppTemplateArguments,
  declarationTypeFields,
  defaultCppString,
  isCppFixedArray,
  isCppTemplateDeclaration,
  readCppDirectInitializer,
  readCppInitializerList,
  readCppStringInitializer,
  recordCppBinding,
  withCppValueScope,
} from './cpp-library.js';
import {
  isNamespaceOrClass,
  readClass,
  readRustRecord,
} from './record-parser.js';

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
// The languages whose arrow functions are read as named functions.
const arrowLanguages = new Set(['javascript', 'typescript']);
const doWhileLanguages = new Set([
  'c',
  'cpp',
  'csharp',
  'java',
  'javascript',
  'typescript',
]);
const modifiers = new Set([
  'public',
  'private',
  'protected',
  'static',
  'internal',
  'final',
  'export',
  'inline',
  'async',
  'local',
]);

export function parseProgram(source, syntax) {
  return (
    readReduction(source, syntax.id) ??
    readLookup(source, syntax.id) ??
    parseSource(source, syntax, parserFor(syntax))
  );
}

// Dialects extend the shared parser and retain its expression and token helpers.
const dialectParsers = new Map();
function parserFor(syntax) {
  const extend = dialects[syntax.id]?.parser;
  if (!extend) {
    return Parser;
  }
  if (!dialectParsers.has(syntax.id)) {
    dialectParsers.set(syntax.id, extend(Parser));
  }
  return dialectParsers.get(syntax.id);
}

const controlWords = new Set([
  'if',
  'else',
  'while',
  'for',
  'foreach',
  'switch',
  'return',
  'do',
  'catch',
  'throw',
]);

const keyword = (token) =>
  token.type === 'name' && !sigiled(token) ? token.value : '';

class BaseParser {
  constructor(tokens, syntax) {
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
    if (sigiled(token) || (this.syntax.id === 'sql' && token.quote)) {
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
      [
        'import',
        'using',
        'package',
        'use',
        'require',
        'require_once',
        'require_relative',
      ].includes(token.value) &&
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

  isFunctionStart() {
    if (this.syntax.functionForm === 'assigned') {
      return (
        this.peek().type === 'name' &&
        this.is(this.syntax.assignment, 1) &&
        this.is('function', 2)
      );
    }
    return this.syntax.functionKeyword
      ? this.isKeywordFunctionStart()
      : this.isPrefixFunctionStart();
  }

  // JavaScript and TypeScript name a function by declaring a constant:
  // `const name = (first, second) => ...` or `const name = single => ...`.
  isArrowFunctionStart() {
    if (
      !arrowLanguages.has(this.syntax.id) ||
      !this.syntax.declarations.includes(this.peek().value) ||
      this.peek(1).type !== 'name' ||
      !this.is('=', 2)
    ) {
      return false;
    }
    if (this.peek(3).type === 'name') {
      return this.is('=>', 4);
    }
    const closing = this.closingParenthesis(3);
    if (closing === undefined) {
      return false;
    }
    // A TypeScript return type may follow the parameters.
    let offset = closing + 1;
    if (this.is(':', offset)) {
      while (
        this.peek(offset).type !== 'end' &&
        this.peek(offset).type !== 'newline' &&
        !this.is('=>', offset)
      ) {
        offset += 1;
      }
    }
    return this.is('=>', offset);
  }

  // A JavaScript or TypeScript class holds functions as static methods:
  // `static name(first, second) { ... }`. Methods of objects need objects in
  // the meta language and are not read.
  isStaticMethodStart() {
    if (!arrowLanguages.has(this.syntax.id) || !this.classDepth) {
      return false;
    }
    let offset = 0;
    while (modifiers.has(this.peek(offset).value)) {
      offset += 1;
    }
    return (
      offset > 0 &&
      this.peek(offset - 1).value === 'static' &&
      this.peek(offset).type === 'name' &&
      this.is('(', offset + 1)
    );
  }

  staticMethodDefinition() {
    while (modifiers.has(this.peek().value)) {
      this.next();
    }
    const functionName = this.expectName();
    const parameters = this.parameterList();
    const returnType = this.accept(':') ? this.typeExpression() : undefined;
    return node('Function', {
      name: functionName,
      parameters,
      returnType,
      body: this.block(),
    });
  }

  // The arrow function as a function of its own: an expression body
  // returns its value.
  arrowFunctionDefinition() {
    this.next();
    const functionName = this.expectName();
    this.expect('=');
    const parameters = this.is('(')
      ? this.parameterList()
      : [{ name: this.expectName(), type: undefined }];
    const returnType = this.accept(':') ? this.typeExpression() : undefined;
    this.expect('=>');
    if (this.is('{')) {
      const body = this.block();
      this.accept(';');
      return node('Function', {
        arrow: 'block',
        name: functionName,
        parameters,
        returnType,
        body,
      });
    }
    const result = this.arrowReturn();
    this.endStatement();
    return node('Function', {
      arrow: result.kind === 'Return' ? 'expression' : 'block',
      name: functionName,
      parameters,
      returnType,
      body: block([result]),
    });
  }

  // [modifiers] function-keyword name
  isKeywordFunctionStart() {
    let offset = 0;
    while (modifiers.has(this.peek(offset).value)) {
      offset += 1;
    }
    return (
      this.is(this.syntax.functionKeyword, offset) &&
      this.peek(offset + 1).type === 'name'
    );
  }

  // Prefix-typed languages: [modifiers] [type] name ( ... ) {
  isPrefixFunctionStart() {
    const offset = this.prefixHeadLength();
    return (
      offset > 0 &&
      this.is('(', offset) &&
      this.peek(offset - 1).type === 'name' &&
      this.isBlockAfterParentheses(offset)
    );
  }

  // The words and type symbols before a function's parameter list.
  prefixHeadLength() {
    if (controlWords.has(this.peek().value)) {
      return 0;
    }
    return typeHeadLength(this);
  }

  // The number of tokens that announce a function defined later, or 0:
  // `int male(int index);` (prototype), `proc male(index: int): int`
  // (heading) or `local male` followed later by `function male` (local).
  announcementLength() {
    switch (this.syntax.forwardDeclarations) {
      case 'prototype':
        return prototypeLength(this);
      case 'heading':
        return this.headingLength();
      case 'local':
        return this.localAnnouncementLength();
      default:
        return 0;
    }
  }

  // A function heading whose line ends before the body marker.
  headingLength() {
    if (!this.isKeywordFunctionStart()) {
      return 0;
    }
    let index = 0;
    while (!['newline', 'end'].includes(this.peek(index).type)) {
      if (this.is(this.syntax.bodyAfter, index)) {
        return 0;
      }
      index += 1;
    }
    return index;
  }

  localAnnouncementLength() {
    const announced = this.peek(1);
    if (
      !this.is('local') ||
      announced.type !== 'name' ||
      !['newline', 'end'].includes(this.peek(2).type)
    ) {
      return 0;
    }
    const defined = this.tokens.some(
      (token, index) =>
        token.value === this.syntax.functionKeyword &&
        this.tokens[index + 1]?.value === announced.value
    );
    return defined ? 2 : 0;
  }

  // Whether the parameter list and any Java throws clause lead to a body.
  isBlockAfterParentheses(offset) {
    const body = javaThrowsEnd(this, this.afterParentheses(offset));
    return body !== undefined && this.is('{', body);
  }

  // The offset of the first token after the parentheses opening at offset,
  // past line ends.
  afterParentheses(offset) {
    let after = (this.closingParenthesis(offset) ?? offset) + 1;
    while (this.peek(after).type === 'newline') {
      after += 1;
    }
    return after;
  }

  // The offset of the ")" closing the parentheses opening at offset.
  closingParenthesis(offset) {
    if (!this.is('(', offset)) {
      return undefined;
    }
    let depth = 0;
    for (let index = offset; this.peek(index).type !== 'end'; index += 1) {
      const { type, value } = this.peek(index);
      if (type === 'symbol') {
        depth += value === '(' ? 1 : value === ')' ? -1 : 0;
      }
      if (depth === 0) {
        return index;
      }
    }
    return undefined;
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
    const head = this.functionHead();
    const { functionName } = head;
    let { returnType } = head;
    // Ruby and Perl may leave out the parentheses of a parameter list.
    const rest = restParameter(this, functionName);
    const parameters = rest ?? (this.is('(') ? this.parameterList() : []);
    const enclosing = beginResults(this);
    if (
      this.accept('->') ||
      (this.syntax.returnArrow && this.accept(this.syntax.returnArrow))
    ) {
      returnType = resultType(this);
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
        if (this.syntax.id === 'swift' && this.peek(1).type === 'name') {
          this.next(); // argument label such as "_"
        } else if (this.syntax.id === 'rust') {
          this.accept('mut');
        }
        const parameterName = this.expectName();
        const type = this.accept(':') ? this.typeExpression() : undefined;
        parameters.push(this.finishParameter({ name: parameterName, type }));
      }
      if (!this.accept(',')) {
        break;
      }
    }
    this.expect(')');
    return parameters;
  }

  typeExpression() {
    const words = [];
    let depth = 0;
    while (true) {
      const token = this.peek();
      depth += typeDepth(token.value);
      if (
        depth === 0 &&
        (token.type === 'newline' ||
          ['{', '=', '=>', ',', ')', ';'].includes(token.value))
      ) {
        break;
      }
      if (token.type === 'end') {
        break;
      }
      words.push(this.next().value);
    }
    return sourceType(words.join(' '));
  }

  // ---- blocks ----
  block() {
    if (this.syntax.blocks === 'braces') {
      while (this.peek().type === 'newline') {
        this.next();
      }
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
    const word = keyword(token);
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
    const rubyLoop = this.syntax.id === 'ruby' && rubyLoopMethod(this);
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
          : this.expression();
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
        this.syntax.id === 'javascript' ||
        this.syntax.id === 'typescript';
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
      while (this.peek().type === 'newline') {
        this.next();
      }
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
    if (this.accept(':')) {
      type = this.typeExpression();
    } else if (this.syntax.typed === 'suffix' && !this.is('=')) {
      type = this.typeExpression();
    }
    const value = this.accept('=') ? this.expression() : undefined;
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
    if (this.accept('=')) {
      return propertyAssignment(this, expression);
    }
    const terminated = this.is(';');
    this.endStatement();
    if (this.syntax.id === 'rust' && !terminated && this.is('}')) {
      return node('Return', { value: expression, implicit: true });
    }
    return node('Evaluate', { expression });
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
    const operator =
      stepOperators[written] ??
      (written === this.syntax.assignment ? '=' : written);
    const value = stepOperators[written] ? number(1) : this.expression();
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
    return this.binary(0);
  }

  additive() {
    return this.binary(this.syntax.id === 'cpp' ? 5 : 4);
  }

  binary(level) {
    if (level === this.levels.length) {
      return this.unary();
    }
    let left = this.binary(level + 1);
    while (true) {
      const token = this.peek();
      const operator = Object.entries(this.levels[level]).find(
        ([, surfaces]) =>
          surfaces.includes(token.value) &&
          (token.type === 'symbol' || token.type === 'name')
      );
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
        if (level === 4 && token.value === '<<' && this.syntax.id !== 'cpp') {
          this.next();
          const right = this.binary(level + 1);
          left = node('Binary', { operator: 'stream', left, right });
          continue;
        }
        return left;
      }
      if (token.value === '..' && this.syntax.id !== 'lua') {
        return left;
      }
      this.next();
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
      const operand = this.unary();
      return operand.kind === 'Number'
        ? { ...operand, value: negateLiteral(operand.value) }
        : node('Unary', { operator: 'negate', operand });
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
    const left = this.postfix();
    const power = powerSymbol(this.syntax.id);
    return power && this.accept(power)
      ? node('Binary', { operator: 'power', left, right: this.unary() })
      : left;
  }

  postfix() {
    let expression = this.primary();
    while (true) {
      let offset = 0;
      while (this.peek(offset).type === 'newline') {
        offset += 1;
      }
      if (this.syntax.blocks === 'braces' && this.is('.', offset)) {
        this.position += offset;
      }
      if (
        ((this.is('.') && this.syntax.operators.concatenate !== '.') ||
          this.is('::')) &&
        this.peek(1).type === 'name'
      ) {
        const separator = this.next().value;
        if (expression.kind !== 'Name') {
          expression = node('Method', {
            receiver: expression,
            name: this.next().value,
          });
          continue;
        }
        expression = name(
          `${calleeName(expression)}${separator}${this.next().value}`
        );
        continue;
      }
      if (
        this.syntax.id === 'perl' &&
        ['Call', 'Invoke'].includes(expression.kind) &&
        this.is('(', 1)
      ) {
        this.accept('->');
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

  // The arguments of a call, from its "(" to its ")".
  callArguments() {
    this.expect('(');
    const values = [];
    while (!this.is(')')) {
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
        return numberLiteral(
          token.value,
          ['python', 'c', 'cpp', 'objc'].includes(this.syntax.id)
        );
      case 'text':
        return this.textLiteral(token);
      case 'name':
        if (sigiled(token)) {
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
    return parseTextLiteral(token, this.syntax, this.constructor);
  }
}

// Constructing the node outside the parser leaves the entire postfix
// expression, including its callee, as the observed concrete production.
function postfixCall(parser, expression, typeArguments) {
  const pointerArgument = typeArguments
    ? undefined
    : cppStringPointerArgument(parser, expression);
  const values = restArguments(parser, expression) ?? parser.callArguments();
  if (pointerArgument?.kind === 'Text') {
    return pointerArgument;
  }
  if (pointerArgument) {
    values[0] = inheritOrigin(pointerArgument, values[0]);
  }
  const member = expression.kind === 'Method';
  if (!member && expression.kind !== 'Name') {
    return node('Invoke', { target: expression, arguments: values });
  }
  return node(typeArguments ? 'CppTemplateCall' : 'Call', {
    callee: member ? `.${expression.name}` : calleeName(expression),
    arguments: member ? [expression.receiver, ...values] : values,
    ...(typeArguments ? { typeArguments } : {}),
  });
}

function calleeName(expression) {
  if (expression.kind !== 'Name') {
    throw new SyntaxError('Only named functions can be called', 0);
  }
  return expression.name;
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

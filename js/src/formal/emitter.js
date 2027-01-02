import { patternText } from './rattle-patterns.js';
import { writeLocalItem } from './rattle-contracts.js';
import { regexQuery } from './regex-sql.js';
import { emitRegex } from './regex-operations.js';
import { writeDartAsync } from './dart-async.js';
import { scalarSelection } from '../meta/scalar-selections.js';
import { agdaPlan } from '../meta/agda-equations.js';
import { scalarRange } from './dialects/scalar-writer.js';
import { writePointerUnit } from './c-pointers.js';
import { writeLookup } from './sqlite-lookup.js';
import { writeReduction } from './real-reductions.js';
import { prepareStorage } from './c-array-lengths.js';
import { runtimeOperations } from '../meta/runtime-operations.js';
import { prepareLibraryWriter, writeAbsoluteValue } from './library-members.js';
import {
  escapeQuoted,
  needsRealRemainder,
  prepareRuntimeOperations,
  runtimeOperationDefinitions,
  writeRuntimeOperation,
} from './runtime-operations.js';
import {
  callableType,
  prepareCallableWriter,
  writeCallable,
  writeFunctionReference,
  writeInvocation,
  writeJavaCallableDeclarations,
} from './callable-writer.js';
import { functionSignature } from '../meta/callables.js';
import { writeStandardError } from './standard-error.js';
import { add, laterCalls, layout, number } from '../meta/tree.js';
import { languageSyntax } from './languages.js';
import { pythonUtf8Declaration, splitVersion } from './versions.js';
import { dialects } from './dialects/index.js';
import { cppFileItems, nativeImportKey } from './cpp-library.js';
import { declaredNames } from './names.js';
import { groupLengthCast, withArrays } from './array-spellings.js';
import {
  declarers,
  formatArguments,
  mergeTexts,
  printers,
  signatures,
} from './statement-spellings.js';
import { writePower } from './power.js';
import { writeQuestion, writePropertyAccess } from './questions.js';
import { writeDocumentationAssignment } from './documentation.js';
import { withQueryWriter } from './query-writer.js';
import { withObjpakWriter } from './objpak-writer.js';
import { withSqlValueWriter } from './sql-values.js';
import {
  cTextInterpolation,
  cTextPrelude,
  dotConcatenation,
  exactIntegerText,
  luaConcatenation,
  nimInterpolation,
  prepareCText,
  requiresConcatenation,
} from './text-building.js';
import { withRealPrinting } from './real-printing.js';
import {
  namedType,
  nativeHandleType,
  withTypeMetadata,
} from './type-metadata.js';
import { withExceptions } from './exceptions.js';
import { loopControlWord } from './loop-control.js';
import { requireProgramWriterSupport } from './writer-support.js';
import {
  writeClass,
  writeObjectExpression,
  objectSyntax,
  supportsObjects,
} from './objects.js';
import {
  literalSteppedHeader,
  literalSteppedTarget,
  rDynamicRange,
  rLoopHeader,
  groovyDynamicRange,
  swiftDynamicRange,
  emitSteppedLoop,
  rangeRuntimeLines,
  rangeRuntimeName,
} from './stepped-range.js';
import * as wide from './wide-accumulators.js';
import { writeArrayAppend } from './array-growth.js';
import {
  compoundDeclaration,
  writeCollectionCall,
} from './collection-writer.js';
import { ioOperations } from '../meta/io.js';
import { writeIo } from './io.js';
import {
  writeRecord,
  recordOutput,
  recordValue,
  writeRecordExpression,
  writeRecordField,
} from './record-writer.js';
import { isRustPrint } from './rust-print.js';
import {
  mappedComments,
  mappedEmitter,
  mappedLine,
  renderLines,
} from '../translation/emission-map.js';
import {
  isReal,
  realValue,
  slashIsReal,
  withRealOperands,
  needsBinary64Operands,
  roundGoProduct,
  withReals,
} from './numbers.js';
import {
  precedence,
  binaryPrecedence,
  joinJavaText,
  embeddings,
  operatorSpelling,
  comparisonParent,
  leftOperandLevel,
  symbols,
  conditionParentheses,
  withoutTerminator,
  importsBeforeLibrary,
  importsAfterLibrary,
  commentLines,
} from './emitter-syntax.js';
export { commentLines } from './emitter-syntax.js';

// Render typed meta programs with the spellings from languages.js and the tables below.

const callableExpressions = {
  FunctionReference: writeFunctionReference,
  Invoke: writeInvocation,
  Lambda: writeCallable,
  BlockLambda: writeCallable,
  Name: (emitter, expression) => emitter.nameExpression(expression),
  AbsoluteValue: writeAbsoluteValue,
};
const isTrivia = (statement) =>
  statement.kind === 'Comment' || statement.kind === 'Blank';

function wideLiteral(value, type) {
  return (
    type !== 'real' &&
    Number.isInteger(value) &&
    (value < -2147483648 || value > 2147483647)
  );
}

class BaseEmitter {
  comments(owner, key = 'comments') {
    mappedComments(this, owner[key] ?? [], (text) => this.comment(text));
  }

  constructor(syntax) {
    this.syntax = syntax;
    // A dialect such as Objective-C is written with the tables of the
    // language family it extends (C), plus its own differences.
    this.id = syntax.family ?? syntax.id;
    this.unit = syntax.id === 'go' ? '\t' : '    ';
    this.lines = [];
    this.depth = 0;
    this.uses = new Set();
  }

  line(content = '') {
    this.lines.push(
      mappedLine(this, content ? this.unit.repeat(this.depth) + content : '')
    );
  }

  terminator() {
    return withoutTerminator.has(this.id) ? '' : ';';
  }

  // ---- names, types, literals ----
  variable(identifier) {
    return this.syntax.variableSigil
      ? `${this.syntax.variableSigil}${identifier}`
      : identifier;
  }

  type(meta) {
    if (meta === 'class-instance') {
      return objectSyntax(this.id).type;
    }
    const systemType = nativeHandleType(this.syntax.id, meta);
    if (typeof systemType === 'string') {
      return systemType;
    }
    const callable = callableType(this, meta);
    if (callable) {
      return callable;
    }
    if (meta?.startsWith('source:')) {
      return namedType(meta, this.id, this.syntax.id === 'rattle');
    }
    const types = this.syntax.types ?? {};
    if (meta === 'text' && this.id === 'cpp') {
      this.uses.add('string');
    }
    if (meta === 'boolean' && this.syntax.id === 'objc') {
      this.uses.add('objc');
    } else if (meta === 'boolean' && this.id === 'c') {
      this.uses.add('stdbool');
    }
    return types[meta] ?? types.integer;
  }

  escape(value, { format } = {}) {
    // Escape literal braces before introducing braced Unicode escapes.
    if (format === 'braces') {
      value = value.replaceAll('{', '{{').replaceAll('}', '}}');
    }
    let result = escapeQuoted(value, this.id, format);
    // Characters that would start an embedded variable, such as $ in PHP.
    for (const sigil of this.syntax.escapeSigils ?? []) {
      result = result.replaceAll(sigil, `\\${sigil}`);
    }
    if (format === 'percent') {
      result = result.replace(/%/g, '%%');
    }
    if (format === 'dollar') {
      result = result.replaceAll('$', '$$$$');
    }
    return result;
  }

  quote(value) {
    return `"${this.escape(value)}"`;
  }

  unary(expression, parent) {
    const operator =
      expression.operator === 'not' ? this.syntax.operators.not : '-';
    const spaced = /\w$/.test(operator) ? `${operator} ` : operator;
    const result = `${spaced}${this.expression(expression.operand, 9)}`;
    const level = this.id === 'python' && expression.operator === 'not' ? 2 : 7;
    return parent > level ? `(${result})` : result;
  }

  expression(expression, parent = 0) {
    const callable = callableExpressions[expression.kind];
    if (callable) {
      return callable(this, expression, parent);
    }
    switch (expression.kind) {
      case 'Number':
        return this.number(expression, parent);
      case 'Text':
        return this.quote(expression.value);
      case 'Boolean':
        this.type('boolean');
        return (
          (this.syntax.words ?? {})[String(expression.value)] ??
          String(expression.value)
        );
      case 'Interpolation':
        return this.interpolation(expression.parts);
      case 'Call':
        return this.call(expression);
      case 'Question':
        return writeQuestion(this, expression);
      case 'Method':
        return writePropertyAccess(this, expression);
      case 'Unary':
        return this.unary(expression, parent);
      case 'Binary':
        return expression.operator === 'power'
          ? writePower(this, expression, parent)
          : this.binary(expression, parent);
      default:
        return this.specialExpression(expression, parent);
    }
  }

  nameExpression(expression) {
    const name = this.variable(expression.name);
    return this.id === 'rust' &&
      (expression.type === 'source:UtObject' ||
        functionSignature(expression.type))
      ? `${name}.clone()`
      : name;
  }

  specialExpression(expression) {
    if (['RegexLiteral', 'RegexTest'].includes(expression.kind)) {
      return emitRegex(this, expression);
    }
    if (ioOperations.has(expression.kind)) {
      return writeIo(this, expression);
    }
    if (runtimeOperations[expression.kind]) {
      return writeRuntimeOperation(this, expression);
    }
    if (expression.kind === 'CollectionCall') {
      return writeCollectionCall(this, expression);
    }
    if (
      expression.kind === 'SizeOf' &&
      ['c', 'cpp', 'objc'].includes(this.id)
    ) {
      return `sizeof(${this.expression(expression.operand)})`;
    }
    if (['RecordConstruction', 'RecordFieldRead'].includes(expression.kind)) {
      return writeRecordExpression(this, expression);
    }
    if (
      ['ObjectConstruction', 'ObjectFieldRead', 'MethodCall'].includes(
        expression.kind
      )
    ) {
      return writeObjectExpression(this, expression);
    }
    if (expression.kind === 'CppTemplateCall') {
      if (this.id !== 'cpp') {
        throw new Error(
          `C++ template call requires a library mapping for ${this.id}`
        );
      }
      return this.call(expression);
    }
    if (['c', 'cpp', 'objc'].includes(this.id)) {
      if (expression.kind === 'AssignmentExpression') {
        return `(${this.variable(expression.name)} = ${this.expression(expression.value)})`;
      }
      if (expression.kind === 'ExpressionSequence') {
        const values = [...expression.steps, expression.value];
        return `(${values.map((value) => this.expression(value)).join(', ')})`;
      }
    }
    throw new Error(
      `Cannot emit ${expression.kind} as an expression in ${this.id}`
    );
  }

  call({ callee, arguments: values, typeArguments, library }) {
    // The library prints this text. std::to_string rounds reals to six decimals.
    if (this.id === 'cpp' && library === 'common' && callee === 'write_text') {
      const [value] = values;
      if (
        value.kind === 'Interpolation' &&
        value.parts.length === 1 &&
        isReal(value.parts[0])
      ) {
        return `${callee}(${this.printed(value.parts[0])})`;
      }
    }
    if (
      isRustPrint(callee) ||
      (this.id === 'rust' &&
        [
          'format!',
          'format_args!',
          'write!',
          'writeln!',
          'eprint!',
          'eprintln!',
        ].includes(callee))
    ) {
      if (this.id !== 'rust') {
        throw new Error(`Rust format requires a native macro in ${this.id}`);
      }
      const written = values.map((value) =>
        value.kind === 'NamedArgument'
          ? `${value.name} = ${this.expression(value.value)}`
          : this.expression(value)
      );
      return `${callee}(${written.join(', ')})`;
    }
    const member = callee.startsWith('.');
    const receiver = member ? `${this.expression(values[0], 10)}` : '';
    const arguments0 = member ? values.slice(1) : values;
    const types = typeArguments
      ? `<${namedType(`source:${typeArguments}`, this.id)}>`
      : '';
    return `${receiver}${callee}${types}(${arguments0.map((value) => this.callArgument(value)).join(', ')})`;
  }

  number({ value, type }, parent) {
    // R needs a suffix to keep integers integral: 1L.
    let suffix =
      typeof value === 'string' || Number.isInteger(value)
        ? (this.syntax.numberSuffix ?? '')
        : '';
    const wide = wideLiteral(value, type);
    if (wide && this.id === 'scala') {
      suffix = this.syntax.longSuffix;
    }
    if (wide && this.id === 'fortran') {
      suffix = '_8';
    }
    // Nim infers int64 outside the signed 32-bit range, even on 64-bit
    // platforms where the distinct native int can hold the same value.
    if (wide && this.id === 'nim' && Number.isSafeInteger(value)) {
      return `system.int(${value})`;
    }
    const written = `${value}${suffix}`;
    return value < 0 && parent > 6 ? `(${written})` : written;
  }

  binary(expression, parent) {
    if (needsRealRemainder(this.syntax, expression)) {
      return writeRuntimeOperation(this, {
        kind: 'RealRemainder',
        type: 'real',
        arguments: [expression.left, expression.right],
      });
    }
    return this.nativeBinary(expression, parent);
  }

  operatorComments(comments, prefix = '') {
    if (!comments?.length || !this.syntax.preserveBorrows) {
      return '';
    }
    const lines = comments.flatMap((comment) =>
      commentLines(this.syntax, this.id, comment.text, comment)
    );
    return `${prefix}${lines.join('\n')}\n`;
  }

  nativeBinary(expression, parent) {
    const [level, rightStep] = binaryPrecedence(
      this.syntax,
      expression.operator
    );
    // R's %% and %/% bind tighter than * and /.
    const tight =
      this.id === 'r' &&
      ['divide', 'floorDivide', 'remainder', 'modulo'].includes(
        expression.operator
      );
    // `a && b || c` keeps its meaning without parentheses, but readers (and
    // C compilers with -Wparentheses) expect them around the inner "and".
    const inner = expression.operator === 'or' ? precedence.and + 1 : level;
    const lhs = this.expression(
      expression.left,
      leftOperandLevel(this.syntax, expression, tight ? 7 : inner)
    );
    const left =
      groupLengthCast(this.id, expression.operator, lhs) +
      this.operatorComments(expression.beforeOperator, '\n');
    const right =
      this.operatorComments(expression.afterOperator) +
      this.expression(
        expression.right,
        comparisonParent(
          expression.operator,
          expression.right,
          tight ? 7 : Math.max(inner, level + rightStep)
        )
      );
    let result;
    if (['divide', 'floorDivide'].includes(expression.operator)) {
      const integer = this.syntax.operators.integerDivide;
      const spelling = this.syntax.integerDivision;
      const whole = (part) => this.expression(part);
      if (integer) {
        result = `${left} ${integer} ${right}`;
      } else if (spelling?.wrapper) {
        return `${spelling.wrapper}(${left} / ${right})`;
      } else if (spelling?.call) {
        return `${spelling.call}(${whole(expression.left)}, ${whole(expression.right)})`;
      } else if (spelling?.method) {
        return `${this.expression(expression.left, 8)}.${spelling.method}(${whole(expression.right)})`;
      } else {
        result = `${left} / ${right}`;
      }
    } else {
      const operator = operatorSpelling(this.syntax, expression.operator);
      result = wide.operation(this.syntax, expression, left, operator, right);
    }
    if (roundGoProduct(expression, this.syntax)) {
      return `float64(${result})`;
    }
    return level < parent ? `(${result})` : result;
  }

  // Text joined with +, computed parts converted with the language's
  // conversion (Python 2: str(value)).
  concatenation(parts) {
    const [convert] = this.syntax.textConversions;
    return parts
      .map((part) => {
        if (part.kind === 'Text') {
          return this.quote(part.value);
        }
        if (part.type === 'text' && this.syntax.textJoin !== 'concatenation') {
          return this.expression(part, 6);
        }
        if (this.syntax.id === 'gml' && isReal(part)) {
          return `string(${this.printed(part)})`;
        }
        return `${convert}(${this.expression(part)})`;
      })
      .join(' + ');
  }

  // Text with the computed parts embedded between delimiters.
  embedded(parts, { prefix = '', open, close, format }) {
    if (this.id === 'nim') {
      return nimInterpolation(this, parts);
    }
    return `${prefix}"${parts.map((part) => (part.kind === 'Text' ? this.escape(part.value, { format }) : `${open}${this.expression(part)}${close}`)).join('')}"`;
  }

  // Text built from literal and computed parts, outside of output calls.
  interpolation(parts) {
    if (requiresConcatenation(this.syntax, parts)) {
      return this.concatenation(parts);
    }
    if (embeddings[this.id]) {
      return this.embedded(parts, embeddings[this.id]);
    }
    switch (this.id) {
      case 'javascript':
      case 'typescript':
        return `\`${parts.map((part) => (part.kind === 'Text' ? part.value.replace(/[`\\]/g, '\\$&').replace(/\$\{/g, '\\${').replace(/\n/g, '\\n').replace(/\r/g, '\\r') : `\${${this.expression(part)}}`)).join('')}\``;
      case 'r':
        return `paste0(${parts.map((part) => exactIntegerText(this, part) ?? this.expression(part)).join(', ')})`;
      case 'php':
      case 'perl':
        return dotConcatenation(this, parts);
      case 'd':
        this.uses.add('std.conv');
        return `text(${parts.map((part) => this.expression(part)).join(', ')})`;
      case 'rust':
        return `format!(${formatArguments(this, parts, 'braces')})`;
      case 'go':
        this.uses.add('fmt');
        return `fmt.Sprintf(${formatArguments(this, parts, 'percent')})`;
      case 'lua':
        return luaConcatenation(this, parts);
      case 'c':
        return cTextInterpolation(this, parts);
      case 'cpp':
        this.uses.add('string');
        return parts
          .map((part, index) =>
            part.kind === 'Text'
              ? index === 0 && !part.value.includes('\0')
                ? `std::string(${this.quote(part.value)})`
                : this.quote(part.value)
              : part.type === 'text'
                ? this.expression(part, 6)
                : `std::to_string(${this.expression(part)})`
          )
          .join(' + ');
      case 'java':
        return joinJavaText(this, parts);
      default:
        throw new Error(
          `${this.syntax.label} has no text interpolation in this translator`
        );
    }
  }

  // ---- statements ----
  print({ value, newline }) {
    const printer = printers[this.id];
    if (!printer) {
      throw new Error(`No output procedure for ${this.syntax.label}`);
    }
    const parts = value.kind === 'Interpolation' ? value.parts : [value];
    return this.ownSpelling(
      'print.line',
      printer(this, {
        value,
        newline,
        parts,
        lineParts: newline ? [...parts, { kind: 'Text', value: '\n' }] : parts,
        single: () => this.expression(recordOutput(value, this.id)),
      })
    );
  }

  // A version of one's own may spell a word of its language differently
  // (print.line, returnArrow, mainName, ...): the usual spelling a writer
  // put down is replaced by its own.
  ownSpelling(concept, written) {
    const spelling = (syntax) =>
      concept.split('.').reduce((table, key) => table?.[key], syntax);
    const own = spelling(this.syntax);
    const usual = spelling(languageSyntax(this.syntax.id));
    return typeof own === 'string' &&
      typeof usual === 'string' &&
      usual &&
      own !== usual &&
      written.includes(usual)
      ? written.replace(usual, own)
      : written;
  }

  interpolationOrText(parts) {
    const merged = mergeTexts(parts);
    return merged.length === 1 && merged[0].kind === 'Text'
      ? this.quote(merged[0].value)
      : this.interpolation(merged);
  }

  // Concrete syntax: a comment keeps its text, its lines and, after code,
  // its place at the end of the line.
  comment(text, { trailing, block } = {}) {
    const lines = commentLines(this.syntax, this.id, text, { block });
    const last = this.lines.length - 1;
    if (trailing && lines.length === 1 && this.lines[last]) {
      this.lines[last] = mappedLine(
        this,
        `${this.lines[last]}${trailing}${lines[0]}`,
        this.lines[last]
      );
      return;
    }
    for (const line of lines) {
      this.line(line);
    }
  }

  // An empty line after a function unless the source had none before the
  // next function; the last one is always set apart from the main program.
  spacedAfter(functions, index) {
    return (
      functions[index].blankAfter !== false || index === functions.length - 1
    );
  }

  // Empty lines kept from the source, never two runs in a row.
  blank(lines = 1) {
    let missing = lines;
    for (let index = this.lines.length - 1; index >= 0; index -= 1) {
      if (this.lines[index] !== '' || missing === 0) {
        break;
      }
      missing -= 1;
    }
    for (let count = 0; count < missing; count += 1) {
      this.line();
    }
  }

  returnStatement({ value }) {
    const end = this.terminator();
    // R's return is a function: a bare `return` would not leave.
    if (!value) {
      return this.id === 'r' ? 'return(invisible())' : `return${end}`;
    }
    return this.id === 'r'
      ? `return(${this.expression(value)})`
      : `return ${this.expression(value)}${end}`;
  }

  printError(statement) {
    return writeStandardError(this, statement);
  }

  condition(expression) {
    const value = this.expression(expression);
    return conditionParentheses.has(this.id) ? `(${value})` : value;
  }

  openBlock(header) {
    switch (this.syntax.blocks) {
      case 'braces':
        this.line(header ? `${header} {` : '{');
        break;
      case 'indentation':
        // Nim's procedure heads end with "=", not ":".
        this.line(header.endsWith('=') ? header : `${header}:`);
        break;
      default:
        this.line(header);
    }
    this.depth += 1;
  }

  closeBlock() {
    this.depth -= 1;
    if (this.syntax.blocks === 'braces') {
      this.line('}');
    }
    if (this.syntax.blocks === 'end') {
      this.line('end');
    }
  }

  body(block) {
    const statements = layout(block.statements);
    for (const statement of statements) {
      this.statement(statement);
    }
    // A block that only holds comments still needs a statement.
    if (
      statements.every(isTrivia) &&
      this.syntax.blocks === 'indentation' &&
      this.depth > 0
    ) {
      this.line(this.syntax.emptyStatement ?? 'pass');
    }
  }

  statement(statement) {
    const end = this.terminator();
    switch (statement.kind) {
      case 'Comment':
        return this.comment(statement.text, statement);
      case 'Blank':
        return this.blank(statement.lines);
      case 'Print':
        return this.line(this.print(statement));
      case 'Evaluate':
        return this.line(`${this.expression(statement.expression)}${end}`);
      case 'PropertyAssignment':
      case 'ObjectFieldWrite':
        return this.objectAssignment(statement, end);
      case 'Return':
        return this.line(this.returnStatement(statement));
      case 'Declaration':
        return this.line(this.declaration(statement));
      case 'Assignment':
        return this.line(this.assignment(statement));
      case 'If':
        return this.ifStatement(statement);
      case 'While':
        return this.whileStatement(statement);
      case 'CountingLoop':
        return this.countingLoop(statement);
      case 'ForEach':
        return this.forEachLoop(statement);
      default:
        return this.compoundStatement(statement, end);
    }
  }

  compoundStatement(statement, end) {
    if (this.syntax.id === 'rattle' && statement.kind === 'RattleLocalItem') {
      return this.line(writeLocalItem(statement));
    }
    switch (statement.kind) {
      case 'PrintError':
        return this.line(this.printError(statement));
      case 'LoopControl': {
        const word = loopControlWord(this.id, statement.action);
        if (!word) {
          throw new Error(`Cannot emit loop ${statement.action} in ${this.id}`);
        }
        return this.line(`${word}${end}`);
      }
      case 'ArrayAppend':
        return this.line(writeArrayAppend(this, statement));
      case 'RecordFieldWrite':
        return this.line(
          `${writeRecordField(this, statement)} = ${recordValue(this, statement.value)}${end}`
        );
      default:
        throw new Error(`Cannot emit ${statement.kind} as a statement`);
    }
  }

  objectAssignment(statement, end) {
    if (
      !supportsObjects(this.id) ||
      (statement.kind === 'PropertyAssignment' &&
        !['python', 'javascript', 'typescript'].includes(this.id))
    ) {
      throw new Error(`Cannot emit property assignment in ${this.syntax.id}`);
    }
    return this.line(
      `${this.expression(statement.object)}${objectSyntax(this.id).member ?? '.'}${statement.property} = ${this.expression(statement.value)}${end}`
    );
  }

  declaration(statement) {
    const compound = compoundDeclaration(this, statement);
    if (compound !== undefined) {
      return compound;
    }
    const native = this.nativeDeclaration(statement);
    if (native !== undefined) {
      return native;
    }
    const { type, value } = statement;
    const initial = this.expression(
      realValue(value ?? number(0), type, this.syntax)
    );
    if (type === 'record-type' && this.id === 'csharp') {
      if (statement.name === 'System') {
        throw new Error('A C# record variable would hide System');
      }
      return `var ${statement.name} = ${initial};`;
    }
    if (type === 'record-type' && this.id === 'groovy') {
      return `def ${statement.name} = ${initial}`;
    }
    const declare = declarers[this.id] ?? declarers.typedPrefix;
    return (
      wide.declaration(this.syntax.id, statement, initial) ??
      declare(this, { ...statement, initial })
    );
  }

  nativeDeclaration(statement) {
    const { name, type, value, cppTemplateType, cppType } = statement;
    if (value?.kind === 'CppDirectInitializer') {
      if (this.id !== 'cpp') {
        throw new Error(
          `C++ direct initialization requires a library mapping for ${this.id}`
        );
      }
      const args = value.arguments.map((arg) => this.expression(arg));
      return `${this.type(cppType ?? type)} ${name}(${args.join(', ')});`;
    }
    if (cppTemplateType) {
      if (this.id !== 'cpp') {
        throw new Error(
          `C++ template type requires a library mapping for ${this.id}`
        );
      }
      if (!value) {
        return `${this.type(type)} ${name}${this.terminator()}`;
      }
      if (value.kind === 'CppInitializerList' && value.direct) {
        return `${this.type(type)} ${name}${this.expression(value)};`;
      }
    }
    if (!value && statement.uninitializedScalar) {
      return `${wide.typeName(this.id, statement) ?? this.type(type)} ${name}${this.terminator()}`;
    }
    return undefined;
  }

  // Recover compound assignments such as `x += 1` from `x = x + 1`.
  assignment({ name: identifier, value: original, operator }) {
    const target = this.variable(identifier);
    // Only the D owned-array lowering produces this assignment operator.
    if (operator === '~=') {
      return `${target} ~= [${this.expression(original)}]${this.terminator()}`;
    }
    const value =
      original.kind === 'Binary'
        ? withRealOperands(original, this.syntax)
        : original;
    const compound = compoundOperator(this.syntax, value);
    // Languages that spell integer division as a call or a wrapper, or with
    // an operator of its own, would lose the truncation with `/=`; `/=` of
    // an integer variable divides integers where `/` depends on the types.
    const plainDivision =
      value.operator === 'divide'
        ? !(this.syntax.integerDivision || this.syntax.operators.integerDivide)
        : value.operator !== 'realDivide' ||
          slashIsReal(this.syntax) ||
          isReal(value.left);
    if (
      compound &&
      plainDivision &&
      value.left.kind === 'Name' &&
      value.left.name === identifier
    ) {
      return `${target} ${compound} ${this.expression(value.right)}${this.terminator()}`;
    }
    return `${target} ${this.syntax.assignment ?? '='} ${this.expression(value)}${this.terminator()}`;
  }

  ifStatement(statement) {
    const then = this.id === 'lua' ? ' then' : '';
    this.openBlock(`if ${this.condition(statement.condition)}${then}`);
    this.body(statement.then);
    let otherwise = statement.otherwise;
    // else-if chains stay flat in every language.
    while (otherwise?.kind === 'If') {
      this.depth -= 1;
      this.line(this.elseIfHeader(otherwise.condition));
      this.depth += 1;
      this.body(otherwise.then);
      otherwise = otherwise.otherwise;
    }
    if (otherwise) {
      this.depth -= 1;
      this.line(
        { braces: '} else {', indentation: 'else:', end: 'else' }[
          this.syntax.blocks
        ]
      );
      this.depth += 1;
      this.body(otherwise);
    }
    this.closeBlock();
  }

  elseIfHeader(expression) {
    const condition = this.condition(expression);
    if (this.syntax.blocks === 'braces') {
      return `} ${this.syntax.bracedElseIf ?? 'else if'} ${condition} {`;
    }
    if (this.syntax.blocks === 'indentation') {
      return `${this.syntax.elseIf ?? 'elif'} ${condition}:`;
    }
    if (this.id === 'lua') {
      return `${this.syntax.elseIf ?? 'elseif'} ${condition} then`;
    }
    return `${this.syntax.elseIf} ${condition}`;
  }

  whileStatement({ condition: test, body }) {
    const forever = test.kind === 'Boolean' && test.value === true;
    const condition = this.condition(test);
    const header = {
      go: forever ? 'for' : `for ${condition}`,
      kova: forever ? 'for' : `for ${condition}`,
      rust: forever ? 'loop' : `while ${condition}`,
      lua: `while ${condition} do`,
    }[this.id];
    this.openBlock(header ?? `while ${condition}`);
    this.body(body);
    this.closeBlock();
  }

  countingLoop(loop) {
    const { variable: identifier, start, end, step, body } = loop;
    if (step && this.rangeIterator) {
      return emitSteppedLoop(this, loop);
    }
    const from = this.expression(start);
    if (step && literalSteppedTarget(this.id)) {
      this.openBlock(literalSteppedHeader(this, loop, from));
      this.body(body);
      this.closeBlock();
      return;
    }
    const last = this.expression(add(end, number(-1)), 5);
    const to = this.expression(end, 5);
    const target = this.variable(identifier);
    const headers = {
      c: `for (${this.type('integer')} ${identifier} = ${from}; ${identifier} < ${to}; ${identifier}++)`,
      cpp: `for (${this.type('integer')} ${identifier} = ${from}; ${identifier} < ${to}; ${identifier}++)`,
      csharp: `for (${this.type('integer')} ${identifier} = ${from}; ${identifier} < ${to}; ${identifier}++)`,
      java: `for (${this.type('integer')} ${identifier} = ${from}; ${identifier} < ${to}; ${identifier}++)`,
      javascript: `for (${this.syntax.declarationKeyword ?? 'let'} ${identifier} = ${from}; ${identifier} < ${to}; ${identifier}++)`,
      typescript: `for (let ${identifier} = ${from}; ${identifier} < ${to}; ${identifier}++)`,
      php: `for (${target} = ${from}; ${target} < ${to}; ${target}++)`,
      go: `for ${identifier} := ${from}; ${identifier} < ${to}; ${identifier}++`,
      python:
        step !== undefined
          ? `for ${identifier} in range(${from}, ${this.expression(end)}, ${this.expression(step)})`
          : start.kind === 'Number' && start.value === 0
            ? `for ${identifier} in range(${this.expression(end)})`
            : `for ${identifier} in range(${from}, ${this.expression(end)})`,
      ruby: `for ${identifier} in ${from}...${to}`,
      lua: `for ${identifier} = ${from}, ${this.expression(add(end, number(-1)))} do`,
      rust: `for ${identifier} in ${from}..${to}`,
      kotlin: `for (${identifier} in ${from} until ${to})`,
      swift: `for ${identifier} in ${halfOpenRange(start, end, from, to, swiftDynamicRange)}`,
      perl: `for my ${target} (${from} .. ${last})`,
      dart: `for (var ${identifier} = ${from}; ${identifier} < ${to}; ${identifier}++)`,
      // A Long start makes the range Long, so a Long end fits.
      scala: `for (${identifier} <- ${start.kind === 'Number' && !from.endsWith('L') ? `${from}${this.syntax.longSuffix}` : from} until ${to})`,
      julia: `for ${identifier} in ${from}:${last}`,
      r: rLoopHeader(
        identifier,
        isLiteralRange(start, end)
          ? `${from}:${last}`
          : `${rDynamicRange}(${from}, ${to})`,
        this.syntax
      ),
      groovy: `for (${identifier} in ${halfOpenRange(start, end, from, to, groovyDynamicRange)})`,
      nim: `for ${identifier} in ${from} ..< ${to}`,
      d: `for (long ${identifier} = ${from}; ${identifier} < ${to}; ${identifier}++)`,
    };
    this.openBlock(
      scalarRange(this.syntax.id, identifier, from, to, loop) ??
        headers[this.id]
    );
    this.body(body);
    this.closeBlock();
  }

  // The loop header is the language's `forEach` template with the loop
  // variable, its type and the array filled in.
  forEachLoop({ variable: identifier, array, body, type = 'integer' }) {
    const fill = {
      type: this.id === 'cpp' && type === 'text' ? 'auto' : this.type(type),
      variable: this.variable(identifier),
      array: this.expression(array),
      'array-name': array.name,
    };
    const template =
      this.id === 'rust' && array.type === 'array<text>'
        ? 'for {variable} in &{array}'
        : this.id === 'rust' && array.type?.startsWith('source:&')
          ? 'for &{variable} in {array}'
          : this.syntax.forEach;
    this.openBlock(template.replace(/\{([a-z-]+)\}/g, (_, key) => fill[key]));
    if (this.id === 'matlab' && array.type === 'array<text>') {
      this.line(`${fill.variable} = ${fill.variable}{1};`);
    }
    this.body(body);
    this.closeBlock();
  }

  // ---- functions and program ----
  signature(item) {
    const write = signatures[this.id] ?? signatures.typedPrefix;
    const parameterType = ({ type, cppType, passing }) => {
      const written = this.type(this.id === 'cpp' ? (cppType ?? type) : type);
      if (passing === 'mutable-reference') {
        if (this.id === 'rust') {
          return `&mut ${written}`;
        }
        if (this.id === 'swift') {
          return `inout ${written}`;
        }
        if (this.id === 'nim') {
          return `var ${written}`;
        }
        if (this.id === 'cpp') {
          return `${written}&`;
        }
      }
      return written;
    };
    const typed = (render) =>
      item.parameters
        .map(
          (parameter) =>
            (this.syntax.id === 'rattle' && parameter.attributes
              ? `${parameter.attributes} `
              : '') +
            render(
              this.syntax.id === 'rattle' && parameter.pattern
                ? patternText(parameter.pattern)
                : this.id === 'rust' && parameter.mutable
                  ? `mut ${parameter.name}`
                  : parameter.name,
              parameterType(parameter),
              parameter.type,
              parameter.passing
            )
        )
        .join(', ');
    const names = item.parameters.map((parameter) => parameter.name).join(', ');
    const returns = item.returnType;
    const after = (arrow) =>
      returns === 'nothing'
        ? ''
        : `${this.ownSpelling('returnArrow', arrow)}${wide.typeName(this.id, item) ?? this.type(returns)}`;
    const head = write({
      version: this.syntax.version,
      integer: this.syntax.types?.integer,
      name: item.name,
      typed,
      names,
      after,
      returns: wide.typeName(this.id, item) ?? this.type(returns),
    });
    // A version of one's own may spell the function keyword differently.
    const own = this.syntax.functionKeyword;
    const usual = languageSyntax(this.syntax.id).functionKeyword;
    return own && usual && own !== usual
      ? head.replace(new RegExp(`(^|\\s)${usual}(?=\\s)`), `$1${own}`)
      : head;
  }

  // `int male(int index);` in C, `proc male(index: int): int` in Nim and
  // `local male` in Lua.
  forwardDeclaration(item) {
    switch (this.syntax.forwardDeclarations) {
      case 'local':
        return `local ${item.name}`;
      case 'heading':
        return this.signature(item).replace(/\s*=$/, '');
      default:
        return `${this.signature(item)};`;
    }
  }

  // Lua defines a function it declared ahead without "local", which would
  // declare a second variable.
  definitionHeading(item) {
    const heading = this.signature(item);
    return this.syntax.forwardDeclarations === 'local' &&
      this.announced?.has(item.name)
      ? heading.replace(/^local /, '')
      : heading;
  }

  functionDefinition(item) {
    if (
      item.documentation &&
      !['python', 'javascript', 'typescript'].includes(this.id)
    ) {
      throw new Error(`Cannot emit runtime documentation in ${this.syntax.id}`);
    }
    this.comments(item, 'comments');
    for (const annotation of item.annotations ?? []) {
      if (!['java', 'kotlin', 'python'].includes(this.id)) {
        throw new Error(`Annotations need a framework mapping for ${this.id}`);
      }
      this.line(`@${this.expression(annotation.expression)}`);
    }
    this.openBlock(this.definitionHeading(item));
    if (item.documentation && this.id === 'python') {
      this.line(this.expression(item.documentation));
    }
    // Perl receives its arguments in @_.
    if (this.syntax.parameters === 'unpacked' && item.parameters.length) {
      const names = item.parameters.map(({ name: id }) => this.variable(id));
      this.line(`my (${names.join(', ')}) = @_;`);
    }
    if (this.uses.has('eager-calls')) {
      for (const { name } of item.parameters) {
        this.line(`base::force(${this.variable(name)})`);
      }
    }
    this.body(item.body);
    this.closeBlock();
    writeDocumentationAssignment(this, item);
  }

  mainHeader() {
    const header = {
      c: 'int main(void)',
      cpp: 'int main()',
      go: 'func main()',
      rust: 'fn main()',
      kotlin: 'fun main()',
      csharp: 'static void Main()',
      java: 'public static void main(String[] args)',
      dart: 'void main()',
      scala: 'def main(args: Array[String]): Unit =',
      julia: 'function main()',
      d: 'void main()',
    }[this.id];
    return header && this.ownSpelling('mainName', header);
  }

  fileHeader(program) {
    // File comments come first, except where a header must open the file.
    if (this.id === 'php') {
      this.lines.push(this.syntax.header ?? '<?php', '');
    }
    this.comments(program, 'comments');
    if (program.comments.length) {
      this.line();
    }
  }

  declareSourceEncoding(lines) {
    if (this.id !== 'python' || this.syntax.version !== '2') {
      return;
    }
    const index = String(lines[0]).startsWith('#!') ? 1 : 0;
    if (
      String(lines[index]) !== pythonUtf8Declaration &&
      lines.some((line) => /[\u0080-\u{10ffff}]/u.test(line))
    ) {
      lines.splice(index, 0, pythonUtf8Declaration);
    }
  }

  program(program) {
    prepareLibraryWriter(this, program);
    prepareCText(this, program);
    prepareCallableWriter(this, program);
    prepareRuntimeOperations(this, program);
    this.rangeIterator = rangeRuntimeName(program, this.syntax);
    const items = this.id === 'cpp' ? cppFileItems(program) : program.functions;
    const insideClass = this.syntax.entryPoint === 'class-method';
    const textDefinitions = runtimeOperationDefinitions(this);
    if (insideClass) {
      this.openBlock(
        this.syntax.container ??
          (this.id === 'csharp' ? 'class Program' : 'class Main')
      );
      textDefinitions.splice(0).forEach((line) => this.line(line));
    }
    // C, Pascal and Ada read from top to bottom, so a function called
    // before its definition is announced by a prototype.
    if (this.syntax.forwardDeclarations) {
      const announced = laterCalls(items);
      this.announced = new Set(announced.map((item) => item.name));
      for (const item of announced) {
        this.line(this.forwardDeclaration(item));
      }
      if (announced.length) {
        this.line();
      }
    }
    for (const definition of program.definitions ?? []) {
      this.typeDefinition(definition);
      this.line();
    }
    items.forEach((item, index) => {
      if (item.kind !== 'Function') {
        this.statement(item);
        return;
      }
      this.functionDefinition(item);
      // A main procedure of its own is set apart from the functions.
      if (
        item.blankAfter !== false ||
        (index === items.length - 1 && this.mainHeader())
      ) {
        this.line();
      }
    });
    this.main(program);
    if (insideClass) {
      writeJavaCallableDeclarations(this);
      this.closeBlock();
    }
    while (this.lines.at(-1) === '') {
      this.lines.pop();
    }
    const body = this.lines;
    this.lines = [];
    this.fileHeader(program);
    const lines = [
      ...this.lines,
      ...this.prelude(program),
      ...textDefinitions,
      ...rangeRuntimeLines(this.rangeIterator, this.id),
      ...body,
    ];
    this.declareSourceEncoding(lines);
    return renderLines(this, lines);
  }

  typeDefinition(definition) {
    if (definition.kind === 'ClassDefinition') {
      writeClass(this, definition);
    } else {
      writeRecord(this, definition);
    }
  }

  recordField(_field, line) {
    this.line(line);
  }

  // The top-level statements, in a main procedure where the language has one.
  main(program) {
    this.comments(program, 'mainComments');
    const [count, vector] = program.mainParameters ?? [];
    const header = count
      ? `int main(int ${this.variable(count.name)}, char **${this.variable(vector.name)})`
      : this.mainHeader();
    if (!header) {
      this.body(program.main);
      return;
    }
    const status = this.syntax.id === 'rattle' && program.main.returnType;
    const result = status === 'integer' ? 'u8' : status && this.type(status);
    this.openBlock(result ? `${header} -> ${result}` : header);
    this.body(program.main);
    this.closeBlock();
    // Julia calls its main function itself.
    if (this.syntax.callMain) {
      this.line();
      this.line(this.syntax.callMain);
    }
  }

  prelude(program) {
    const lines = [];
    if (this.id === 'go') {
      lines.push('package main', '');
    }
    lines.push(...(this.syntax.prelude ?? []));
    if (
      this.id === 'perl' &&
      (this.uses.has('perl-utf8') ||
        [...declaredNames(program)].some((id) => /[^\p{ASCII}]/u.test(id)))
    ) {
      lines.push('use utf8;', 'use open qw(:std :encoding(UTF-8));');
    }
    const used = (headers) =>
      headers.filter(([use]) => this.uses.has(use)).map(([, line]) => line);
    const library = program.libraryImports ?? [];
    const imported = new Set(library.map(nativeImportKey));
    lines.push(...used(importsBeforeLibrary), ...library);
    lines.push(
      ...used(importsAfterLibrary).filter(
        (line) => !imported.has(nativeImportKey(line))
      )
    );
    cTextPrelude(this, lines);
    if (lines.length && lines.at(-1) !== '') {
      lines.push('');
    }
    // Objective-C includes each header once with #import.
    return this.syntax.id === 'objc'
      ? lines.map((line) =>
          line === '#include <stdarg.h>'
            ? line
            : line.replace(/^#include\b/, '#import')
        )
      : lines;
  }
}

const isLiteralRange = (start, end) =>
  start.kind === 'Number' &&
  end.kind === 'Number' &&
  Number(start.value) < Number(end.value);

// With a negative upper bound, Swift can read ..<- as one operator.
const halfOpenRange = (start, end, from, to, prefix) =>
  isLiteralRange(start, end) && !to.startsWith('-')
    ? `${from}..<${to}`
    : prefix === groovyDynamicRange
      ? `${prefix}([${from}, ${to}])`
      : `${prefix}(${from}, ${to})`;

// A word operator such as Mod has no corresponding %= assignment.
function compoundOperator(syntax, value) {
  if (
    syntax.compoundAssignment === false ||
    value.kind !== 'Binary' ||
    needsRealRemainder(syntax, value) ||
    needsBinary64Operands(value, syntax) ||
    roundGoProduct(value, syntax)
  ) {
    return undefined;
  }
  const { operator } = value;
  if (
    ['add', 'subtract', 'multiply', 'divide', 'realDivide'].includes(operator)
  ) {
    return `${symbols[operator]}=`;
  }
  return operator === 'remainder' && operatorSpelling(syntax, operator) === '%'
    ? '%='
    : undefined;
}

// Arrays are written by a mixin of their own, which the dialects inherit.
const Emitter = withRealPrinting(
  withSqlValueWriter(
    withQueryWriter(
      withObjpakWriter(
        withExceptions(withTypeMetadata(withReals(withArrays(BaseEmitter))))
      )
    )
  )
);

export function emitProgram(program, languageId) {
  const LanguageEmitter = emitterFor(languageId);
  const syntax = languageSyntax(languageId);
  requireProgramWriterSupport(program, languageId, syntax);
  const reduction =
    writePointerUnit(program, syntax.id) ??
    writeReduction(program, languageId) ??
    scalarSelection(program, languageId) ??
    agdaPlan(program, languageId) ??
    regexQuery(program, languageId) ??
    writeLookup(program, languageId);
  if (reduction) {
    return reduction;
  }
  const scalar = wide.scalarSyntax(program, syntax);
  const stored = prepareStorage(program, scalar, syntax);
  const output =
    syntax.id === 'rattle' && program.rattle
      ? { ...scalar, preserveBorrows: true }
      : scalar;
  const writer = mappedEmitter(new LanguageEmitter(output));
  return writeDartAsync(
    stored.prelude + writer.program(stored.program),
    syntax
  );
}

// Module items have crate scope. Reuse the Rust expression writer for the
// literal elements, with an array type that is valid in a constant item.
export function emitRustTextArrayConstant(name, array) {
  const emitter = new Emitter(languageSyntax('rust'));
  const values = array.elements.map((element) => emitter.expression(element));
  return `pub(crate) const ${name}: [&str; ${values.length}] = [${values.join(', ')}];`;
}

// Languages with a program layout of their own (Fortran, Pascal, Ada,
// Visual Basic, Bash, MATLAB, Zig, Lean, Rocq) extend the shared emitter in
// dialects/.
const dialectEmitters = new Map();
export function emitterFor(languageId) {
  const extend = dialects[splitVersion(languageId).id]?.emitter;
  if (!extend) {
    return Emitter;
  }
  if (!dialectEmitters.has(extend)) {
    dialectEmitters.set(extend, extend(Emitter));
  }
  return dialectEmitters.get(extend);
}

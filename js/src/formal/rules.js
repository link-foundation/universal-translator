import { readCallbacks } from './callbacks.js';
import { lowerCArrayResults, raiseCArrayResults } from './c-array-results.js';
import perlFunctions from '../../../data/runtime/perl-functions.json' with { type: 'json' };
import phpFunctions from '../../../data/runtime/php-functions.json' with { type: 'json' };
import { librarySpellings } from '../meta/ontology.js';
import {
  lowerTextEquality,
  recognizeRuntimeHelpers,
  recognizeTextReceivers,
} from './runtime-operations.js';
import { lexicalArrows } from '../meta/callables.js';
import { recognizeRandomIntegers } from './random-integers.js';
import {
  recognizeStandardError,
  redirectsNativePrint,
} from './standard-error.js';
// Rule layers. Each rule is a small, named function from tree to tree, so
// callers can reorder, remove, replace or decorate any of them.
//
// "understanding" rules turn a parsed source program into the language
// independent meta program; "meaning" rules run after type inference;
// "context" rules adapt the program to its target (for example comments).

import {
  recognizeCommonLibrary,
  spellCommonLibrary,
} from './common-library.js';
import { lowerSocketParameters, raiseArgumentCalls } from './io.js';
import {
  functionScope,
  counterBindings,
  captureRangeBounds,
} from './function-scope.js';
import { block, layout, node, rewrite, text, walk } from '../meta/tree.js';
import { countingLoops } from './lifting.js';
import {
  normalizeNumericTests,
  raiseTruthFunctions,
  readTruthBinding,
  spellTruthBindings as spellNumericTruthBindings,
} from '../meta/truth.js';
import { languageSyntax, namingConvention } from './languages.js';
import { splitVersion } from './versions.js';
import { arithmeticOperator, slashOperator } from './numbers.js';
import { recognizeQuestions } from './questions.js';
import { recognizeDocumentation } from './documentation.js';
import { normalizeObjectiveCConditions, recognizeObjpak } from './objpak.js';
import { recognizeSqlValues } from './sql-values.js';
import {
  constructedText,
  finishNativeText,
  recognizeBuiltTextCalls,
  recognizeNativeText,
} from './text-building.js';
import { recognizeSteppedRanges } from './stepped-range.js';
import {
  recognizeBinary64,
  recognizeRealPrinting as unwrapRealPrinting,
} from './real-printing.js';
import { lowerTextRepetition } from './text-repetition.js';
import { raiseBufferedGmlLines } from './gml-output.js';
import { lowerJavaStringBuilders } from './java-string-builders.js';
import { lowerJavaNio } from './java-nio.js';
import { recognizeRecordInstances } from './record-instances.js';
import { recognizeObjects } from './objects.js';
import { recognizeArrayGrowth } from './array-growth.js';
import { collectionOperations } from '../meta/collections.js';
import { isRustPrint, nativeRustPrint, rustPrintParts } from './rust-print.js';
import { lowerVectorClones, recognizeOwnedTexts } from './rust-texts.js';
import { raiseIntegerArithmetic } from '../meta/integer-arithmetic.js';
import {
  asciiName,
  avoidReserved,
  declaredNames,
  machineSymbol,
  readMachineSymbol,
  nameWords,
  neutralName,
  renameDeclared,
  reservedWords,
  restoreReserved,
  spellName,
} from './names.js';
import {
  expandArrayFills,
  raiseArrayFills,
  recognizeArrays,
} from './arrays.js';
import { expandForEach, raiseForEach } from './for-each.js';
import {
  cppDecimalText,
  cppIntegerCalls,
  cppStringParts,
  isCppCharacterConcat,
  markCppFileItems,
} from './cpp-library.js';
import {
  attachComments,
  inheritOrigin,
  mapOrigins,
  pushComment,
  sourceOrigin,
} from '../translation/source-origins.js';

// ---------------------------------------------------------------------------
// Understanding layer
// ---------------------------------------------------------------------------

const entryNames = new Set(['main', 'Main']);

function flattenClasses(items) {
  return items.flatMap((item) =>
    item.kind === 'Class' ? flattenClasses(item.items) : [item]
  );
}

// "Program.square" for every function of a class of the program.
function classFunctionNames(items, owner) {
  return items.flatMap((item) => {
    if (item.kind === 'Class') {
      return classFunctionNames(item.items, item.name);
    }
    return owner && item.kind === 'Function' ? [`${owner}.${item.name}`] : [];
  });
}

// `Program.square(3)` calls a function of the program. The classes are
// flattened, so the call names the plain function.
function unqualifyClassCalls(program, items) {
  const qualified = new Set(classFunctionNames(items));
  if (!qualified.size) {
    return program;
  }
  return rewrite(program, (current) =>
    current.kind === 'Call' && qualified.has(current.callee)
      ? { ...current, callee: current.callee.split('.').at(-1) }
      : current
  );
}

function isCallTo(statement, functionName) {
  const expression =
    statement.kind === 'Evaluate' ? statement.expression : undefined;
  return (
    expression?.kind === 'Call' &&
    expression.callee === functionName &&
    expression.arguments.length === 0
  );
}

function isPythonMainGuard(statement) {
  return (
    statement.kind === 'If' &&
    statement.condition.kind === 'Binary' &&
    statement.condition.left.kind === 'Name' &&
    statement.condition.left.name === '__name__'
  );
}

// Sort top-level items into file comments, imports, functions and
// statements. Comments directly above a function belong to that function.
function collectItems(items) {
  const program = node('Program', {
    comments: [],
    imports: [],
    functions: [],
    main: block(),
  });
  let pending = [];
  const append = (trivia) => {
    for (const item of trivia.filter(({ kind }) => kind === 'Comment')) {
      pushComment(program.comments, item.text, sourceOrigin(item));
    }
  };
  for (const item of lexicalArrows(items)) {
    if (item.kind === 'Comment' || item.kind === 'Blank') {
      pending.push(item);
      continue;
    }
    const isFirstCode =
      program.imports.length +
        program.functions.length +
        (program.definitions?.length ?? 0) +
        program.main.statements.length ===
      0;
    if (isFirstCode) {
      // Comments before the last empty line describe the file; the ones
      // after it (all of them without an empty line) describe the first item.
      const split = pending.findLastIndex(({ kind }) => kind === 'Blank');
      append(pending.slice(0, Math.max(split, 0)));
      pending = pending.slice(split + 1);
    }
    // An empty line after a function is kept only where the source has one.
    const previous = program.functions.at(-1);
    if (previous && previous.blankAfter === undefined) {
      previous.blankAfter = pending.some(({ kind }) => kind === 'Blank');
    }
    if (item.kind === 'Import') {
      // An import keeps no comments: the ones above it describe the file.
      append(pending);
      program.imports.push(item.text);
    } else if (item.kind === 'Function') {
      program.functions.push(
        attachComments(inheritOrigin({ ...item }, item), 'comments', pending)
      );
    } else if (['RecordDefinition', 'ClassDefinition'].includes(item.kind)) {
      (program.definitions ??= []).push(
        attachComments(inheritOrigin({ ...item }, item), 'comments', pending)
      );
    } else {
      if (item.cppFileOrder !== undefined) {
        pending = mapOrigins(pending, (trivia) => ({
          ...trivia,
          cppFileOrder: item.cppFileOrder,
        }));
      }
      program.main.statements.push(...pending, item);
    }
    pending = [];
  }
  program.main.statements.push(...pending);
  program.main = block(layout(program.main.statements));
  return program;
}

const isExitSuccess = (statement) =>
  statement?.kind === 'Return' &&
  statement.value?.kind === 'Number' &&
  statement.value.value === 0;

function cEntryParameters(entry) {
  const [count, vector] = entry.parameters;
  if (
    entry.name !== 'main' ||
    entry.parameters.length !== 2 ||
    count.type !== 'integer' ||
    vector.type?.replaceAll(' ', '') !== 'source:char**'
  ) {
    return undefined;
  }
  const names = new Set([count.name, vector.name]);
  let used = false;
  walk(entry.body, (item) => {
    if (
      [
        'Name',
        'Assignment',
        'AssignmentExpression',
        'IndexAssignment',
      ].includes(item.kind) &&
      names.has(item.name)
    ) {
      used = true;
    }
  });
  if (used) {
    return [
      node('Parameter', { ...count, type: 'integer' }),
      node('Parameter', { ...vector, type: 'array<text>' }),
    ];
  }
  return undefined;
}

// Collect functions, the entry point and file comments into a Program. The
// body of `main` becomes the program's main block.
export function findEntryPoint(source, { from } = {}) {
  const id = from ? splitVersion(from).id : source.language;
  if (id === 'c' || id === 'cpp') {
    source = raiseArgumentCalls(source, id);
  }
  const items = id === 'cpp' ? markCppFileItems(source.items) : source.items;
  const program = readCallbacks(
    unqualifyClassCalls(collectItems(flattenClasses(items)), items),
    id
  );
  const own = from && languageSyntax(from).mainName;
  const entry = program.functions.find(
    (item) => entryNames.has(item.name) || item.name === own
  );
  if (!entry) {
    return program;
  }
  const leftovers = program.main.statements.filter(
    (statement) =>
      !isCallTo(statement, entry.name) && !isPythonMainGuard(statement)
  );
  const statements = [...leftovers, ...entry.body.statements];
  // `return 0;` at the end of C's main is the default exit status.
  if (isExitSuccess(statements.at(-1))) {
    statements.pop();
  }
  const parameters = ['c', 'cpp'].includes(id)
    ? cEntryParameters(entry)
    : undefined;
  return inheritOrigin(
    {
      ...program,
      functions: program.functions.filter((item) => item !== entry),
      main: block(statements),
      mainComments: entry.comments,
      ...(parameters ? { mainParameters: parameters } : {}),
    },
    program
  );
}

// The output procedures of each language, described as data.
const lineCalls = new Set(librarySpellings('library-print-line', 'call'));
const textCalls = new Set(librarySpellings('library-print', 'call'));
const percentCalls = new Set(librarySpellings('library-print', 'format'));

function joinWithSpaces(values, separator = text(' ')) {
  if (values.length === 1) {
    return values[0];
  }
  const parts = [];
  values.forEach((value, index) => {
    if (index > 0) {
      parts.push(separator);
    }
    parts.push(value);
  });
  return node('Interpolation', { parts });
}

// The parts of a printf-style format with its values, or undefined when the
// format holds a placeholder the meta language does not express (a width, a
// precision, a hexadecimal) or the values do not match the placeholders: the
// call then stays a call, since a text that drops a value or a digit is wrong.
function readPercentFormat(format, values) {
  const pattern = /%(?:l{0,2}d|i|s|c|v|t|%|l?[fgeG])|%/g;
  const parts = [];
  let last = 0;
  let index = 0;
  for (const match of format.matchAll(pattern)) {
    if (match[0] === '%') {
      return undefined;
    }
    if (match.index > last) {
      parts.push(text(format.slice(last, match.index)));
    }
    if (match[0] === '%%') {
      parts.push(text('%'));
    } else if (index < values.length) {
      parts.push(values[index++]);
    } else {
      return undefined;
    }
    last = match.index + match[0].length;
  }
  if (index < values.length) {
    return undefined;
  }
  if (last < format.length) {
    parts.push(text(format.slice(last)));
  }
  return parts;
}

export function partsToValue(parts) {
  const merged = [];
  for (const part of parts) {
    if (part.kind === 'Text' && merged.at(-1)?.kind === 'Text') {
      merged[merged.length - 1] = text(merged.at(-1).value + part.value);
    } else if (!(part.kind === 'Text' && part.value === '')) {
      merged.push(part);
    }
  }
  if (merged.length === 0) {
    return text('');
  }
  // A format with a single placeholder prints just that value.
  if (merged.length === 1) {
    return merged[0];
  }
  return node('Interpolation', { parts: merged });
}

function withoutTrailingNewline(parts) {
  const last = parts.at(-1);
  if (last?.kind === 'Text' && last.value.endsWith('\n')) {
    return {
      parts: [...parts.slice(0, -1), text(last.value.slice(0, -1))],
      newline: true,
    };
  }
  return { parts, newline: false };
}

function streamParts(expression) {
  if (expression.kind === 'Binary' && expression.operator === 'stream') {
    return [...streamParts(expression.left), expression.right];
  }
  return [expression];
}

const knownPrint = (callee) =>
  lineCalls.has(callee) ||
  textCalls.has(callee) ||
  percentCalls.has(callee) ||
  isRustPrint(callee) ||
  callee === 'echo';

// Which kind of output procedure a call names: 'line' when it ends the line,
// 'text' when the text carries its own line ends.
function printKind(
  callee,
  { printCalls: own, print: renamed, caseInsensitive }
) {
  // A version of one's own may give the line output another name.
  if (renamed?.line === callee && !knownPrint(callee)) {
    return 'line';
  }
  if (own) {
    const matches = (name) =>
      caseInsensitive
        ? name.toLowerCase() === callee.toLowerCase()
        : name === callee;
    return own.line.some(matches)
      ? 'line'
      : own.text.some(matches)
        ? 'text'
        : undefined;
  }
  if (lineCalls.has(callee)) {
    return 'line';
  }
  return textCalls.has(callee) || callee === 'echo' ? 'text' : undefined;
}

// Python's print(..., sep=, end=) and Swift's print(..., separator:,
// terminator:): an empty end keeps the line open ("" reads as an empty
// interpolation where quotes interpolate), and any other end is printed
// after the values, so `end="!"` is not lost.
function printLine(values, named, rubyPuts) {
  if (rubyPuts && values.length === 1) {
    const [value] = values;
    const { parts, newline } = withoutTrailingNewline(
      value.kind === 'Interpolation' ? value.parts : [value]
    );
    if (newline) {
      return node('Print', { value: partsToValue(parts), newline });
    }
  }
  const separator = named.sep ?? named.separator;
  const joined = values.length ? joinWithSpaces(values, separator) : text('');
  const end = named.end ?? named.terminator;
  if (end === undefined) {
    return node('Print', { value: joined, newline: true });
  }
  const empty =
    (end.kind === 'Text' && end.value === '') ||
    (end.kind === 'Interpolation' && end.parts.length === 0);
  if (empty) {
    return node('Print', { value: joined, newline: false });
  }
  const flat = [joined, end].flatMap((value) =>
    value.kind === 'Interpolation' ? value.parts : [value]
  );
  const { parts, newline } = withoutTrailingNewline(flat);
  return node('Print', { value: partsToValue(parts), newline });
}

function printFromCall(call, syntax) {
  const kind = printKind(call.callee, syntax);
  const values = call.arguments.filter(
    (value) => value.kind !== 'NamedArgument'
  );
  const namedArguments = call.arguments.filter(
    (value) => value.kind === 'NamedArgument'
  );
  if (isRustPrint(call.callee)) {
    return printFromRust(call, values, namedArguments);
  }
  const named = Object.fromEntries(
    namedArguments.map((value) => [value.name, value.value])
  );
  // D's writeln prints its arguments one after another, without spaces.
  if (kind === 'line' && syntax.printCalls?.adjacent) {
    const flat = values.flatMap((value) =>
      value.kind === 'Interpolation' ? value.parts : [value]
    );
    return node('Print', { value: partsToValue(flat), newline: true });
  }
  if (kind === 'line') {
    return printLine(
      values,
      named,
      syntax.id === 'ruby' && call.callee === 'puts'
    );
  }
  if (kind === 'text') {
    const flat = values.flatMap((value) =>
      value.kind === 'Interpolation' ? value.parts : [value]
    );
    const { parts, newline } = withoutTrailingNewline(flat);
    return node('Print', { value: partsToValue(parts), newline });
  }
  if (percentCalls.has(call.callee) && values[0]?.kind === 'Text') {
    const read = readPercentFormat(values[0].value, values.slice(1));
    if (!read) {
      return undefined;
    }
    const { parts, newline } = withoutTrailingNewline(read);
    return node('Print', { value: partsToValue(parts), newline });
  }
  return undefined;
}

function printFromRust(call, [format, ...values], named) {
  const line = call.callee === 'println!';
  if (line && !format && named.length === 0) {
    return node('Print', { value: text(''), newline: true });
  }
  if (format?.kind !== 'Text') {
    return undefined;
  }
  const formatParts = rustPrintParts(format.value, values, named);
  if (formatParts === undefined) {
    return node('Evaluate', {
      expression: nativeRustPrint(call, format.value, named),
    });
  }
  const { parts, newline } = line
    ? { parts: formatParts, newline: true }
    : withoutTrailingNewline(formatParts);
  return node('Print', { value: partsToValue(parts), newline });
}

// Replace each known output procedure with the Print concept.
export function recognizePrint(program, { from } = {}) {
  const syntax = from ? languageSyntax(from) : {};
  return rewrite(program, (current) => {
    if (current.kind !== 'Evaluate') {
      return current;
    }
    const expression = current.expression;
    if (expression.kind === 'Call') {
      return redirectsNativePrint(expression, syntax)
        ? current
        : (printFromCall(expression, syntax) ?? current);
    }
    if (expression.kind === 'Binary' && expression.operator === 'stream') {
      const [stream, ...values] = streamParts(expression);
      if (stream.kind === 'Name' && /cout$/.test(stream.name)) {
        const endsLine =
          values.at(-1)?.kind === 'Name' && /endl$/.test(values.at(-1).name);
        const { parts, newline } = withoutTrailingNewline(
          endsLine ? [...values.slice(0, -1), text('\n')] : values
        );
        return node('Print', { value: partsToValue(parts), newline });
      }
    }
    return current;
  });
}

function recognizeRealPrinting(program, settings) {
  // Recognize native output before unwrapping its real arguments.
  const parsed =
    program.realPrintingBindings?.length &&
    ['c', 'cpp', 'objc'].includes(languageSyntax(settings.from).id)
      ? recognizePrint(program, settings)
      : program;
  return unwrapRealPrinting(recognizeBinary64(parsed), settings);
}

// `str(total)` printed or joined to a text converts only what printing and
// interpolation already convert, so the conversion is dropped there.
export function dropTextConversions(program, { from } = {}) {
  const syntax = from && languageSyntax(from);
  const conversions = syntax?.textConversions;
  const concatenated = syntax?.textJoin === 'concatenation';
  if (
    !conversions?.length ||
    (concatenated && declaredNames(program).has(conversions[0].split('.')[0]))
  ) {
    return program;
  }
  const isConversion = (value) =>
    value.kind === 'Call' &&
    conversions.includes(value.callee) &&
    value.arguments.length === 1;
  const unwrap = (value) => (isConversion(value) ? value.arguments[0] : value);
  const isText = (value) =>
    ['Text', 'Interpolation'].includes(value.kind) ||
    (value.kind === 'Binary' &&
      value.operator === 'add' &&
      (isText(value.left) || isText(value.right)));
  // The parts of text joined with +: `"n is " + str(n) + ", half "` is the
  // text, n and the text again.
  const partsOf = (value) =>
    value.kind === 'Interpolation'
      ? value.parts
      : value.kind === 'Binary' && value.operator === 'add' && isText(value)
        ? [...partsOf(value.left), ...partsOf(value.right)]
        : [unwrap(value)];
  // `str(n) + str(n)` joins two texts: it is the interpolation of n and n,
  // not the sum n + n.
  const joined = (current) =>
    node('Interpolation', {
      parts: [...partsOf(current.left), ...partsOf(current.right)],
    });
  const joinedText = rewrite(program, (current) => {
    if (current.kind === 'Print') {
      return { ...current, value: unwrap(current.value) };
    }
    if (current.kind === 'Interpolation') {
      return { ...current, parts: current.parts.map(unwrap) };
    }
    if (
      current.kind === 'Binary' &&
      current.operator === 'add' &&
      (isConversion(current.left) || isConversion(current.right))
    ) {
      return joined(current);
    }
    if (
      current.kind === 'Binary' &&
      current.operator === 'add' &&
      (isText(current.left) || isText(current.right))
    ) {
      return {
        ...current,
        left: unwrap(current.left),
        right: unwrap(current.right),
      };
    }
    return current;
  });
  // Printing and joins already consume their conversions. Any remaining
  // conversion is a single field, including inside comparisons and calls.
  return concatenated
    ? rewrite(joinedText, (value) =>
        isConversion(value)
          ? node('Interpolation', { parts: value.arguments })
          : value
      )
    : joinedText;
}

// Add the names a tree reads to a set.
function addReadNames(tree, names) {
  walk(tree, (current) => {
    if (current.kind === 'Name') {
      names.add(current.name);
    }
  });
}

// Languages without declarations (Python, Ruby, PHP) declare a variable by
// assigning it for the first time. A variable read before its first
// assignment (`x = x + 1`, or `if x > 0` above `x = 0`) is not declared
// there: it comes from outside, as in a statement translated on its own.
export function declareOnFirstAssignment(program, { from } = {}) {
  const { id, version } = splitVersion(from ?? '');
  const lexical =
    version !== 'es5' && ['javascript', 'typescript'].includes(id);
  const declareIn = (body, known) => {
    const counter = lexical ? counterBindings(body, known) : undefined;
    const scope = new Set(known);
    const read = new Set();
    const visitBlock = (current) => {
      // Only implicit declarations introduced here need a new declaration
      // if another block initializes the same name. Outer writes persist.
      const introduced = [];
      const statements = mapOrigins(current.statements, (statement) => {
        const next = visitStatement(statement);
        if (statement.kind === 'Assignment' && next.kind === 'Declaration') {
          introduced.push(next.name);
        }
        return next;
      });
      for (const name of introduced) {
        scope.delete(name);
        read.delete(name);
      }
      return { ...current, statements };
    };
    const visitLoop = (statement) => {
      const { variable, start, end, step, array } = statement;
      addReadNames([start, end, step, array], read);
      // A later simple assignment can introduce a new target binding
      // after a Python loop. Keep outer bindings and preceding reads.
      const fresh =
        id === 'python' && !scope.has(variable) && !read.has(variable);
      scope.add(variable);
      const loop = { ...statement, body: visitBlock(statement.body) };
      if (fresh) {
        scope.delete(variable);
        read.delete(variable);
      }
      return counter && statement.kind === 'CountingLoop'
        ? counter(loop)
        : loop;
    };
    const visitStatement = (statement) => {
      if (statement.kind === 'If') {
        addReadNames(statement.condition, read);
        return {
          ...statement,
          then: visitBlock(statement.then),
          otherwise:
            statement.otherwise &&
            (statement.otherwise.kind === 'Block'
              ? visitBlock(statement.otherwise)
              : visitStatement(statement.otherwise)),
        };
      }
      if (statement.kind === 'While') {
        addReadNames(statement.condition, read);
        return { ...statement, body: visitBlock(statement.body) };
      }
      if (statement.kind === 'CountingLoop' || statement.kind === 'ForEach') {
        return visitLoop(statement);
      }
      // The value is read before the variable is assigned.
      addReadNames(statement, read);
      if (
        statement.kind === 'Assignment' &&
        statement.operator === '=' &&
        !scope.has(statement.name) &&
        !read.has(statement.name)
      ) {
        scope.add(statement.name);
        // A Python hint (`total: int = 0`) gives the declared type.
        return node('Declaration', {
          name: statement.name,
          ...(statement.type ? { type: statement.type } : {}),
          value: statement.value,
          mutable: true,
        });
      }
      if (statement.kind === 'Declaration') {
        scope.add(statement.name);
      }
      return statement;
    };
    return visitBlock(body);
  };
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => ({
      ...item,
      body: declareIn(
        item.body,
        item.parameters.map((parameter) => parameter.name)
      ),
    })),
    main: declareIn(
      program.main,
      (program.mainParameters ?? []).map(({ name }) => name)
    ),
  };
}

function compoundMutation(current) {
  switch (current.kind) {
    case 'RecordFieldWrite':
      return current.object;
    case 'ArrayAppend':
      return current.array;
    case 'CollectionCall':
      return collectionOperations.get(current.operation)?.access === 'write'
        ? current.arguments[0]
        : undefined;
    default:
      return undefined;
  }
}

export function inferCompoundMutability(program) {
  const changed = new Set();
  walk(program, (current) => {
    const receiver = compoundMutation(current);
    if (receiver?.kind === 'Name') {
      changed.add(receiver.name);
    }
  });
  return changed.size
    ? rewrite(program, (current) =>
        current.kind === 'Declaration' && changed.has(current.name)
          ? { ...current, elementsAssigned: true }
          : current
      )
    : program;
}

// A variable is mutable exactly when the program assigns it again. Rust,
// Swift and Nim also need mutable bindings for modified containers.
function mutations(program) {
  const assigned = new Set();
  const stored = new Set();
  rewrite(program, (current) => {
    if (['Assignment', 'AssignmentExpression'].includes(current.kind)) {
      assigned.add(current.name);
    }
    if (current.kind === 'Update' && current.operand.kind === 'Name') {
      assigned.add(current.operand.name);
    }
    const changed =
      current.kind === 'SetInsert'
        ? current.collection
        : compoundMutation(current);
    if (changed?.kind === 'Name') {
      stored.add(changed.name);
    }
    if (current.kind === 'IndexAssignment') {
      stored.add(current.name);
    }
    if (current.kind === 'Call') {
      const mutator =
        /^(.*)\.(?:push|pop|shift|unshift|splice|sort|reverse|append|extend|insert|remove|clear)$/u.exec(
          current.callee
        );
      if (mutator) {
        stored.add(mutator[1]);
      }
    }
    return current;
  });
  return { assigned, stored };
}

export function inferMutability(program) {
  const { assigned, stored } = mutations(program);
  return rewrite(program, (current) => {
    if (current.kind !== 'Declaration') {
      return current;
    }
    const marked = { ...current, mutable: assigned.has(current.name) };
    delete marked.elementsAssigned;
    if (stored.has(current.name)) {
      marked.elementsAssigned = true;
    }
    return marked;
  });
}

export function dropSourceDetails(program) {
  return rewrite(program, (current) => {
    if (current.kind === 'Print' && current.fromLibrary) {
      const rest = { ...current };
      delete rest.fromLibrary;
      return rest;
    }
    if (current.kind === 'Return' && current.implicit) {
      const rest = { ...current };
      delete rest.implicit;
      return rest;
    }
    return current;
  });
}

const compoundMeanings = {
  '+=': 'add',
  '-=': 'subtract',
  '*=': 'multiply',
  '/=': 'divide',
  '%=': 'remainder',
};

// `x += v` means `x = x + v`; the meta language keeps only the plain form.
// `/=` divides like the language's `/`.
export function expandCompoundAssignment(program, { from } = {}) {
  const meanings = {
    ...compoundMeanings,
    '/=': from ? slashOperator(languageSyntax(from)) : 'divide',
    '//=': from
      ? arithmeticOperator(languageSyntax(from), '//', 'divide')
      : 'divide',
    '%=': from
      ? arithmeticOperator(languageSyntax(from), '%', 'remainder')
      : 'remainder',
  };
  return rewrite(program, (current) => {
    if (current.kind !== 'Assignment' || current.operator === '=') {
      return current;
    }
    const operator = meanings[current.operator];
    if (!operator) {
      throw new Error(`Unknown assignment operator "${current.operator}"`);
    }
    return node('Assignment', {
      name: current.name,
      operator: '=',
      value: node('Binary', {
        operator,
        ...(operator === 'floorDivide' && current.operator === '/='
          ? { slashDivision: true }
          : {}),
        left: { kind: 'Name', name: current.name },
        right: current.value,
      }),
    });
  });
}

// PHP's "." operator, R's `paste0(...)` and Go's `fmt.Sprintf(...)` join
// text: the same concept as an interpolation.
export function concatenationOperator(program, { from } = {}) {
  const syntax = from ? languageSyntax(from) : {};
  const call = syntax.concatenateCall;
  const format = syntax.formatCall;
  return rewrite(program, (current) => {
    const joined =
      current.kind === 'Binary' && current.operator === 'concatenate'
        ? [current.left, current.right]
        : current.kind === 'Call' && current.callee === call
          ? current.arguments
          : current.kind === 'Call' &&
              current.callee === format &&
              current.arguments[0]?.kind === 'Text'
            ? readPercentFormat(
                current.arguments[0].value,
                current.arguments.slice(1)
              )
            : undefined;
    return joined ? constructedText(joined) : current;
  });
}

// `let mut first = first;` at the start of a Rust, Kotlin or Swift function
// only exists because parameters are immutable there. It is a detail of the
// source language (see copyReassignedParameters), not part of the meaning.
export function dropParameterCopies(program) {
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => {
      const statements = [...item.body.statements];
      let parameters = item.parameters;
      const copiedParameter = (statement) =>
        statement?.kind === 'Declaration' &&
        statement.value?.kind === 'Name' &&
        parameters.find(
          ({ name }) =>
            name === statement.value.name &&
            (name === statement.name ||
              copyName(statement.name) === neutralName(name))
        );
      for (
        let parameter = copiedParameter(statements[0]);
        parameter;
        parameter = copiedParameter(statements[0])
      ) {
        const copy = statements.shift().name;
        parameters = parameters.map((current) =>
          current === parameter ? { ...current, name: copy } : current
        );
      }
      return {
        ...item,
        parameters,
        body: { ...item.body, statements },
      };
    }),
  };
}

// The neutral name of the parameter that a copy named `name` is made from.
const copyName = (name) => ['initial', ...nameWords(name)].join('-');

// Languages without an integer division operator call a library procedure:
// JavaScript writes `Math.trunc(a / b)`, Perl `int(a / b)`, PHP
// `intdiv(a, b)`, Julia `div(a, b)` and Groovy `a.intdiv(b)`. Each means
// the meta operator "divide". The language description names its spelling.
function integerDivision(
  call,
  { wrapper, call: callee, method, operator = 'divide' }
) {
  const [first, second] = call.arguments;
  const divide = (left, right) => node('Binary', { operator, left, right });
  if (
    call.callee === wrapper &&
    call.arguments.length === 1 &&
    first.kind === 'Binary' &&
    ['divide', 'floorDivide', 'realDivide'].includes(first.operator)
  ) {
    return { ...first, operator };
  }
  if (call.callee === callee && call.arguments.length === 2) {
    return divide(first, second);
  }
  if (method && call.callee === `.${method}` && call.arguments.length === 2) {
    return divide(first, second);
  }
  // a.intdiv(b) with a named receiver reads as the callee "a.intdiv".
  if (
    method &&
    call.callee.endsWith(`.${method}`) &&
    call.arguments.length === 1
  ) {
    return divide(
      { kind: 'Name', name: call.callee.slice(0, -method.length - 1) },
      first
    );
  }
  return undefined;
}

export function integerDivisionCalls(program, { from } = {}) {
  const { id } = splitVersion(from ?? '');
  const spellings = [
    ['library-integer-division', 'divide'],
    ['library-floor-division', 'floorDivide'],
  ].flatMap(([library, operator]) =>
    ['wrapper', 'call', 'method'].flatMap((form) =>
      librarySpellings(library, form, id).map((spelling) => ({
        [form]: spelling,
        operator,
      }))
    )
  );
  return rewrite(program, (current) => {
    if (current.kind !== 'Call') {
      return current;
    }
    for (const spelling of spellings) {
      const divided = integerDivision(current, spelling);
      if (divided) {
        return divided;
      }
    }
    return current;
  });
}

const perlBuiltins = new Set(perlFunctions);
const phpBuiltins = new Set(phpFunctions);

// Escape the entire suffix family so box and box_ stay distinct in Rust.
// Python uses range() for loops. Go uses range and the predeclared
// slice operations even when the source has locals with those names.
function escapedBinding(identifier, language, role) {
  const stem = identifier.replace(/_+$/u, '').toLowerCase();
  if (language === 'perl') {
    return (
      role === 'function' && perlBuiltins.has(identifier.replace(/_+$/u, ''))
    );
  }
  if (language === 'php') {
    return role === 'function' && phpBuiltins.has(stem);
  }
  if (language === 'go') {
    return ['range', 'len', 'make', 'cap', 'copy', 'append'].includes(stem);
  }
  return ['rust', 'javascript', 'typescript'].includes(language)
    ? reservedWords[language].has(stem)
    : language === 'python' && stem === 'range';
}

// Fold naming conventions only where a spelling identifies one binding.
// Keep distinct names such as dog/Dog and mathematical symbols such as Δ.
export function neutralNames(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  const neutral = (identifier) =>
    neutralName(language ? restoreReserved(identifier, language) : identifier);
  if (
    ![
      'javascript',
      'typescript',
      'python',
      'rust',
      'go',
      'c',
      'cpp',
      'java',
      'kotlin',
      'scala',
      'groovy',
      'dart',
      'd',
      'swift',
      'csharp',
      'ruby',
      'php',
      'perl',
    ].includes(language)
  ) {
    return renameDeclared(program, neutral, Boolean(language));
  }
  const names = new Map();
  const used = new Set();
  const collisions = new Set();
  for (const identifier of declaredNames(program)) {
    const key = neutral(identifier);
    // The parser keeps "new Array" as one callee. A local constructor
    // must keep its spelling so that it still shadows the built-in.
    if (
      identifier === 'Array' &&
      ['javascript', 'typescript'].includes(language)
    ) {
      collisions.add(key);
    }
    if (used.has(key)) {
      collisions.add(key);
    }
    used.add(key);
    names.set(identifier, key);
  }
  return renameDeclared(
    program,
    (identifier, role) => {
      const key = names.get(identifier);
      if (language === 'dart' && identifier.startsWith('utid_')) {
        return readMachineSymbol(identifier);
      }
      if (
        language === 'ruby' &&
        /^_+\p{Lu}/u.test(identifier) &&
        !names.has(identifier.slice(1))
      ) {
        const local = identifier.slice(1);
        if (collisions.has(key) || /^[^\p{ASCII}]$/u.test(local)) {
          return local;
        }
      }
      if (
        collisions.has(key) &&
        escapedBinding(identifier, language, role) &&
        identifier.endsWith('_') &&
        !names.has(identifier.replace(/_+$/u, ''))
      ) {
        return identifier.slice(0, -1);
      }
      return collisions.has(key) || /^[^\p{ASCII}]$/u.test(identifier)
        ? identifier
        : key;
    },
    true
  );
}

// `i = a; while (i < b) { ...; i += 1 }` is the counting loop `for i in a..b`
// written at a lower level, as languages without a counting loop over a
// computed range (R, for example) spell it. Raising it lets every language
// write its own counting loop again.
export function raiseCountingLoops(program) {
  return rewrite(program, (current) =>
    current.kind === 'Block'
      ? { ...current, statements: countingLoops(current.statements) }
      : current
  );
}

// A Perl dialect may give one or both Boolean literals their own words.
function spellTruthBindings(program, { to, target }) {
  return to === 'perl'
    ? spellNumericTruthBindings(program, languageSyntax(target ?? to).words)
    : program;
}

export function raiseTruthValues(program, context = {}) {
  const words = context.from && languageSyntax(context.from).words;
  if (words?.true !== '1' && words?.false !== '0') {
    return program;
  }
  return rewrite(raiseTruthFunctions(program), (current) => {
    const { condition } = current;
    if (
      ['If', 'While'].includes(current.kind) &&
      condition?.kind === 'Number' &&
      [0, 1].includes(condition.value)
    ) {
      return {
        ...current,
        condition: inheritOrigin(
          node('Boolean', { value: condition.value === 1 }),
          condition
        ),
      };
    }
    return readTruthBinding(current);
  });
}

// The statement an indentation language writes into an empty block
// (Python's `pass`, Nim's `discard`) does nothing, so it is no statement of
// the meta language. Without this rule `pass` read back as a variable.
export function dropEmptyStatements(program, { from } = {}) {
  const syntax = from ? languageSyntax(from) : undefined;
  if (syntax?.blocks !== 'indentation') {
    return program;
  }
  const empty = syntax.emptyStatement ?? 'pass';
  return rewrite(program, (current) =>
    current.kind === 'Evaluate' &&
    current.expression?.kind === 'Name' &&
    current.expression.name === empty
      ? undefined
      : current
  );
}

export const understandingRules = [
  recognizeDocumentation,
  recognizeSqlValues,
  (program, settings) =>
    recognizeBuiltTextCalls(program, settings, readPercentFormat),
  recognizeNativeText,
  recognizeRealPrinting,
  finishNativeText,
  recognizeRuntimeHelpers,
  recognizeSteppedRanges,
  recognizeRandomIntegers,
  recognizeObjpak,
  lowerJavaStringBuilders,
  lowerJavaNio,
  findEntryPoint,
  recognizeQuestions,
  concatenationOperator,
  recognizeOwnedTexts,
  integerDivisionCalls,
  recognizeCommonLibrary,
  recognizeArrays,
  recognizeStandardError,
  recognizePrint,
  dropTextConversions,
  dropEmptyStatements,
  expandCompoundAssignment,
  dropParameterCopies,
  declareOnFirstAssignment,
  raiseCountingLoops,
  raiseArrayFills,
  raiseForEach,
  raiseTruthValues,
  recognizeObjects,
  recognizeRecordInstances,
  recognizeArrayGrowth,
  captureRangeBounds,
  inferMutability,
  dropSourceDetails,
  neutralNames,
  raiseCArrayResults,
];

// ---------------------------------------------------------------------------
// Meaning layer (after type inference)
// ---------------------------------------------------------------------------

// `"Total: " + total` is text concatenation, which the meta language keeps
// as one interpolation independent of the target's operator.
export function concatenationToInterpolation(program, { from } = {}) {
  const cpp = from && splitVersion(from).id === 'cpp';
  const calls = cpp && cppIntegerCalls(program);
  return rewrite(program, (current) => {
    if (cpp && current.kind === 'Call') {
      return cppDecimalText(current, calls);
    }
    if (current.kind === 'Binary' && current.operator === 'add') {
      if (cpp && isCppCharacterConcat(current.left, current.right)) {
        // The native overload adds a character, not its decimal code.
        return { ...current, kind: 'CppCharacterConcat', type: 'text' };
      }
      const sides = cpp
        ? cppStringParts(current.left, current.right)
        : [current.left, current.right];
      if (!sides || (!cpp && current.type !== 'text')) {
        return current;
      }
      const parts = sides.flatMap((part) =>
        part.kind === 'Interpolation' ? part.parts : [part]
      );
      const value = partsToValue(parts);
      // `"" + year` is the text of `year`: the name keeps its own type.
      return ['Text', 'Interpolation'].includes(value.kind)
        ? { ...value, type: 'text' }
        : node('Interpolation', { parts: [value], type: 'text' });
    }
    return current;
  });
}

function normalizeIntegerConditions(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  return ['python', 'javascript', 'typescript'].includes(language)
    ? normalizeNumericTests(program, language)
    : program;
}

// A repeated v.size() can look like a mutating
// method call until type inference resolves it to a Length.
function raiseTypedCountingLoops(program, { from } = {}) {
  return from && splitVersion(from).id === 'cpp'
    ? raiseCountingLoops(program)
    : program;
}

export const meaningRules = [
  lowerVectorClones,
  recognizeTextReceivers,
  raiseTypedCountingLoops,
  lowerTextRepetition,
  raiseForEach,
  raiseIntegerArithmetic,
  concatenationToInterpolation,
  raiseBufferedGmlLines,
  normalizeObjectiveCConditions,
  normalizeIntegerConditions,
];

// ---------------------------------------------------------------------------
// Context layer: adapt comments to the target language.
// ---------------------------------------------------------------------------

function escapeExpression(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function adaptCommentText(comment, from, to) {
  const source = languageSyntax(from);
  const target = languageSyntax(to);
  let result = comment.replace(
    new RegExp(`(\\bin )${escapeExpression(source.label)}(?![\\w#+])`, 'g'),
    `$1${target.label}`
  );
  for (const [term, sourceWord] of Object.entries(source.terms)) {
    const targetWord = target.terms[term];
    if (targetWord && sourceWord !== targetWord) {
      result = result.replace(
        new RegExp(`\\b${escapeExpression(sourceWord)}\\b`, 'g'),
        targetWord
      );
    }
  }
  return result;
}

export function adaptComments(program, { from, to, mode }) {
  if (mode === 'same-effect') {
    const stripped = rewrite(program, (current) =>
      current.kind === 'Comment' ? undefined : current
    );
    return inheritOrigin(
      {
        ...stripped,
        comments: [],
        mainComments: [],
        functions: mapOrigins(stripped.functions, (item) => ({
          ...item,
          comments: [],
        })),
      },
      stripped
    );
  }
  if (mode === 'literal' || from === to) {
    return program;
  }
  return mapComments(program, (value) => adaptCommentText(value, from, to));
}

// Apply a change to the text of every comment in the program.
export function mapComments(program, change) {
  const adapted = rewrite(program, (current) =>
    current.kind === 'Comment'
      ? { ...current, text: change(current.text) }
      : current
  );
  return inheritOrigin(
    {
      ...adapted,
      comments: (adapted.comments ?? []).map(change),
      mainComments: (adapted.mainComments ?? []).map(change),
      functions: mapOrigins(adapted.functions, (item) => ({
        ...item,
        comments: (item.comments ?? []).map(change),
      })),
    },
    adapted
  );
}

// A rule that replaces glossary phrases in comments, longest phrase first.
// Use it as a layer to change comment language without changing the code,
// for example from Russian to English.
export function commentGlossary(phrases) {
  const ordered = [...phrases].sort(
    (left, right) => right.source.length - left.source.length
  );
  return (program) =>
    mapComments(program, (text) =>
      ordered.reduce(
        (current, { source, target }) => current.split(source).join(target),
        text
      )
    );
}

// Rust, Kotlin and Swift parameters cannot be reassigned. When a function
// assigns a parameter, the target works on a mutable local copy instead.
// Scala cannot declare a local with the name of a parameter, so there the
// parameter itself is renamed: `def f(initialFirst: Long)` with
// `var first: Long = initialFirst`.
export function copyReassignedParameters(program, { to }) {
  const { id, immutableParameters: immutable } = languageSyntax(to);
  if (!immutable) {
    return program;
  }
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => {
      const { assigned, stored } = mutations(item.body);
      if (['rust', 'swift', 'nim'].includes(id)) {
        for (const identifier of stored) {
          assigned.add(identifier);
        }
      }
      const source = (parameter) =>
        assigned.has(parameter.name) && immutable === 'renamed'
          ? copyName(parameter.name)
          : parameter.name;
      const copies = item.parameters
        .filter((parameter) => assigned.has(parameter.name))
        .map((parameter) =>
          node('Declaration', {
            name: parameter.name,
            type: parameter.type,
            value: {
              kind: 'Name',
              name: source(parameter),
              type: parameter.type,
            },
            mutable: true,
          })
        );
      return copies.length
        ? {
            ...item,
            parameters: item.parameters.map((parameter) => ({
              ...parameter,
              name: source(parameter),
            })),
            body: block([...copies, ...item.body.statements]),
          }
        : item;
    }),
  };
}

// Spell every declared name in the target's naming convention.
export function spellNames(program, { from, to, target }) {
  const syntax = languageSyntax(to);
  return renameDeclared(
    functionScope(program, from, to),
    (identifier, role) => {
      // Transliterating a mathematical letter could merge Δ with D or δ with d.
      if (
        ['c', 'cpp', 'perl'].includes(to) &&
        /^[^\p{ASCII}]$/u.test(identifier)
      ) {
        return identifier;
      }
      const spelled = spellName(identifier, namingConvention(syntax, role));
      // Preserve mathematical letters and escape the marker itself on Dart.
      const name =
        syntax.machine ||
        (to === 'dart' &&
          (/[^\p{ASCII}]/u.test(spelled) || spelled.startsWith('utid_')))
          ? machineSymbol(identifier, spelled)
          : asciiName(spelled, to, syntax);
      // Ruby treats an initial capital as a constant, even inside a method.
      if (to === 'ruby' && /^_*\p{Lu}/u.test(name)) {
        return `_${name}`;
      }
      if (escapedBinding(name, to, role)) {
        return `${name}_`;
      }
      const spelling = avoidReserved(name, to);
      return target === 'javascript@es5' &&
        ['require', 'utCommon'].includes(spelling)
        ? `${spelling}_`
        : spelling;
    }
  );
}

export const contextRules = [
  adaptComments,
  copyReassignedParameters,
  lowerCArrayResults,
  expandArrayFills,
  expandForEach,
  lowerTextEquality,
  spellTruthBindings,
  spellNames,
  spellCommonLibrary,
  lowerSocketParameters,
];

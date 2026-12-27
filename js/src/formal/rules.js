import {
  argumentPassing,
  borrowArguments,
  freshArrayArguments,
} from './argument-passing.js';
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
import { recognizeStandardError } from './standard-error.js';
import {
  recognizeCommonLibrary,
  spellCommonLibrary,
} from './common-library.js';
import { lowerSocketParameters, raiseArgumentCalls } from './io.js';
import {
  functionScope,
  declareOnFirstAssignment,
  captureRangeBounds,
} from './function-scope.js';
import { block, layout, node, rewrite, walk } from '../meta/tree.js';
import { raiseCountingLoops } from '../meta/counting-loops.js';
import {
  normalizeNumericTests,
  raiseTruthFunctions,
  readTruthBinding,
  spellTruthBindings as spellNumericTruthBindings,
} from '../meta/truth.js';
import {
  languageSyntax,
  namingConvention,
  scalarLanguageIds,
} from './languages.js';
import { pythonUtf8Declaration, splitVersion } from './versions.js';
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
import { lowerVectorClones, recognizeOwnedTexts } from './rust-texts.js';
import { raiseIntegerArithmetic } from '../meta/integer-arithmetic.js';
import {
  asciiName,
  avoidReserved,
  declaredNames,
  encodedSymbol,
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
import {
  readPercentFormat,
  partsToValue,
  recognizePrint,
} from './print-rules.js';
export { partsToValue, recognizePrint } from './print-rules.js';

// Rule layers. Each rule is a small, named function from tree to tree, so
// callers can reorder, remove, replace or decorate any of them.
//
// "understanding" rules turn a parsed source program into the language
// independent meta program; "meaning" rules run after type inference;
// "context" rules adapt the program to its target (for example comments).

export { raiseCountingLoops };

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

function isScriptFunction(entry, from, id, program) {
  return (
    !entry ||
    (from &&
      id !== 'vb' &&
      languageSyntax(from).entryPoint === 'top-level' &&
      !program.main.statements.some(isPythonMainGuard))
  );
}

// Nested JS function declarations are bound on block entry. Before they
// become lexical closures, place the group before its first forward use.
// Keep earlier initializers in scope and never move an arrow initializer.
function hoistLocalFunctions(current) {
  if (current.kind !== 'Block') {
    return current;
  }
  const local = (item) => item.kind === 'Function' && !item.arrow;
  const names = new Set(
    current.statements.filter(local).map((item) => item.name)
  );
  const last = current.statements.findLastIndex(local);
  for (const [index, statement] of current.statements.entries()) {
    if (index >= last) {
      break;
    }
    if (local(statement)) {
      continue;
    }
    let used = false;
    walk(statement, (item) => {
      used ||= names.has(item.kind === 'Name' ? item.name : item.callee);
    });
    if (used) {
      const tail = current.statements.slice(index);
      return {
        ...current,
        statements: [
          ...current.statements.slice(0, index),
          ...tail.filter(local),
          ...tail.filter((item) => !local(item)),
        ],
      };
    }
  }
  return current;
}

// The Python 2 writer adds this directive for Unicode source. Retain its
// concrete token but do not carry it into documentation in other languages.
function semanticItems(items, id, from) {
  if (id === 'cpp') {
    return markCppFileItems(items);
  }
  if (from !== 'python@2') {
    return items;
  }
  const source = sourceOrigin(items[0])?.source;
  if (!source || !/\P{ASCII}/u.test(source)) {
    return items;
  }
  const index = Number(source.startsWith('#!'));
  if (
    source.split(/\r?\n/u, 2)[index] === pythonUtf8Declaration &&
    items[index]?.kind === 'Comment' &&
    items[index].text === pythonUtf8Declaration.slice(2)
  ) {
    return items.filter((_, position) => position !== index);
  }
  return items;
}

// Collect functions, the entry point and file comments into a Program. The
// body of `main` becomes the program's main block.
export function findEntryPoint(source, { from } = {}) {
  const id = from ? splitVersion(from).id : source.language;
  if (['c', 'cpp', 'scala', 'kotlin', 'groovy', 'dart', 'zig'].includes(id)) {
    source = raiseArgumentCalls(source, id);
  }
  if (id === 'javascript' || id === 'typescript') {
    source = rewrite(source, hoistLocalFunctions);
  }
  const items = semanticItems(source.items, id, from);
  const program = readCallbacks(
    unqualifyClassCalls(collectItems(flattenClasses(items)), items),
    id
  );
  if (source.pointerBindings) {
    program.pointerBindings = source.pointerBindings;
  }
  const own = from && languageSyntax(from).mainName;
  const entry = program.functions.find(
    (item) => entryNames.has(item.name) || item.name === own
  );
  if (isScriptFunction(entry, from, id, program)) {
    return program;
  }
  const leftovers = program.main.statements.filter(
    (statement) =>
      !isCallTo(statement, entry.name) && !isPythonMainGuard(statement)
  );
  // A Rust snippet may mix script statements with a main function.
  // Keep the scopes distinct when both declare local bindings.
  if (
    id === 'rust' &&
    leftovers.some(
      (item) =>
        item.kind === 'Declaration' &&
        entry.body.statements.some(
          (local) => local.kind === 'Declaration' && local.name === item.name
        )
    )
  ) {
    return {
      ...program,
      main: block([
        ...leftovers,
        node('Evaluate', {
          expression: node('Call', { callee: entry.name, arguments: [] }),
        }),
      ]),
    };
  }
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
  if (
    !conversions?.length ||
    declaredNames(program).has(conversions[0].split('.')[0])
  ) {
    return program;
  }
  const isConversion = (value) =>
    value.kind === 'Call' &&
    conversions.includes(value.callee) &&
    value.arguments.length === 1;
  const unwrap = (value) => (isConversion(value) ? value.arguments[0] : value);
  const joinedText = rewrite(program, (current) => {
    if (current.kind === 'Print') {
      return { ...current, value: unwrap(current.value) };
    }
    if (current.kind === 'Interpolation') {
      return { ...current, parts: current.parts.map(unwrap) };
    }
    return current;
  });
  // Keep explicit text operands until type inference can distinguish
  // (a + b) + str(n) with text bindings from an integer sum. The shared
  // concatenation pass then flattens just the text operations.
  return rewrite(joinedText, (value) =>
    isConversion(value)
      ? node('Interpolation', { parts: value.arguments })
      : value
  );
}

export { declareOnFirstAssignment };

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

// Separate a function's local writes from identically named bindings in
// other functions and in the entry point.
function byFunction(program, mark) {
  if (program.kind !== 'Program' || !program.functions?.length) {
    return mark(program);
  }
  const functions = mapOrigins(program.functions, mark);
  return inheritOrigin(
    { ...mark({ ...program, functions: [] }), functions },
    program
  );
}

export function inferCompoundMutability(program) {
  return byFunction(program, markCompoundMutability);
}

function markCompoundMutability(program) {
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
  return byFunction(program, markMutability);
}

function markMutability(program) {
  const { assigned, stored } = mutations(program);
  const declared = new Set();
  const repeated = new Set();
  walk(program, (item) => {
    if (item.kind === 'Declaration') {
      if (declared.has(item.name)) {
        repeated.add(item.name);
      }
      declared.add(item.name);
    }
  });
  // Sibling blocks can reuse a spelling. Zig rejects var for a binding
  // whose only apparent writes belong to a different block.
  const reused = (item) =>
    item.kind === 'Declaration' && repeated.has(item.name);
  return rewrite(program, (current) => {
    if (current.kind === 'Block' && current.statements.some(reused)) {
      const local = mutations(current);
      current.statements = mapOrigins(current.statements, (item) =>
        reused(item) ? markBinding(item, local.assigned, local.stored) : item
      );
    }
    if (current.kind !== 'Declaration') {
      return current;
    }
    return markBinding(current, assigned, stored);
  });
}

function markBinding(current, assigned, stored) {
  const marked = { ...current, mutable: assigned.has(current.name) };
  delete marked.elementsAssigned;
  if (stored.has(current.name)) {
    marked.elementsAssigned = true;
  }
  return marked;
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
export function dropParameterCopies(program, { from } = {}) {
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => {
      const statements = [...item.body.statements];
      let parameters = item.parameters;
      const copiedParameter = (statement) =>
        (statement?.kind === 'Declaration' ||
          (from === 'elixir' &&
            statement?.kind === 'Assignment' &&
            !parameters.some((p) => p.name === statement.name))) &&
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
        if (from === 'elixir') {
          // An independent Elixir binding can still read its source.
          let used = false;
          walk(statements.slice(1), (item) => {
            used ||= item.name === parameter.name;
          });
          if (used) {
            break;
          }
        }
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
// Python uses range() for loops and str() for text conversions.
// Go uses range and predeclared slice operations when source locals
// have the same names.
function escapedBinding(identifier, language, role) {
  const stem = identifier.replace(/_+$/u, '').toLowerCase();
  // A script's ordinary main must not shadow the target's generated entry point.
  if (
    role === 'function' &&
    stem === 'main' &&
    ['main-function', 'class-method'].includes(
      languageSyntax(language).entryPoint
    )
  ) {
    return true;
  }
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
  if (language === 'lua') {
    return ['table', 'common_library', 'tostring'].includes(stem);
  }
  return ['rust', 'javascript', 'typescript'].includes(language)
    ? reservedWords[language].has(stem)
    : language === 'python' && ['range', 'str'].includes(stem);
}

const foldedBindings = new Set(['vb', 'ada', 'pascal', 'fortran', 'nim']);

// Fold naming conventions only where a spelling identifies one binding.
// Keep distinct names such as dog/Dog and mathematical symbols such as Δ.
export function neutralNames(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  const neutral = (identifier) => {
    if (foldedBindings.has(language) && /^utid_/iu.test(identifier)) {
      return readMachineSymbol(identifier.toLowerCase());
    }
    return neutralName(
      language ? restoreReserved(identifier, language) : identifier
    );
  };
  if (
    ![
      ...scalarLanguageIds,
      'objc',
      'bash',
      'matlab',
      'lean',
      'rocq',
      'gml',
      'sql',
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
      'zig',
      'd',
      'swift',
      'csharp',
      'ruby',
      'julia',
      'lua',
      'r',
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
      if (
        ([
          'objc',
          'bash',
          'matlab',
          'gml',
          'dart',
          'lua',
          'r',
          'zig',
          'elixir',
          'kova',
          'blood',
        ].includes(language) ||
          from === 'python@2') &&
        identifier.startsWith('utid_')
      ) {
        return readMachineSymbol(identifier);
      }
      if (
        ['ruby', 'crystal'].includes(language) &&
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

// A single expansion such as "$count" reads back as the binding itself.
// Text arguments need the decimal spelling of an integer binding.
const bashTextInputs = new Set([
  'TextCompare',
  'TextLength',
  'TextUtf8Length',
  'TextUtf16Length',
  'TextItem',
  'TextSlice',
  'TextCharacters',
]);

function bashTextArguments(current) {
  if (!bashTextInputs.has(current.kind)) {
    return current;
  }
  const count = current.kind === 'TextCompare' ? 2 : 1;
  const args = current.arguments.map((part, index) =>
    index < count && part.type === 'integer'
      ? node('Interpolation', { parts: [part], type: 'text' })
      : part
  );
  return { ...current, arguments: args };
}

// `"Total: " + total` is text concatenation, which the meta language keeps
// as one interpolation independent of the target's operator.
export function concatenationToInterpolation(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  const cpp = language === 'cpp';
  const calls = cpp && cppIntegerCalls(program);
  return rewrite(program, (current) => {
    if (language === 'bash') {
      current = bashTextArguments(current);
    }
    // External meta bypasses the source reader's concatenation rule.
    if (current.kind === 'Binary' && current.operator === 'concatenate') {
      return {
        ...constructedText([current.left, current.right]),
        type: 'text',
      };
    }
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
  argumentPassing,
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
  program = borrowArguments(program, id);
  const scalar = ['blood', 'elixir', 'kova', 'rattle'].includes(id);
  if (!immutable && !scalar) {
    return program;
  }
  const fresh = scalar && freshArrayArguments(program);
  const occupied = scalar && declaredNames(program);
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => {
      const { assigned, stored } = mutations(item.body);
      const owned = new Set();
      if (!immutable) {
        assigned.clear();
      }
      if (scalar) {
        item.parameters.forEach(({ name, type, passing }, index) => {
          if (!stored.has(name) || !['array', 'array<real>'].includes(type)) {
            return;
          }
          if (
            !passing &&
            !occupied.has(copyName(name)) &&
            fresh(item.name, index)
          ) {
            assigned.add(name);
            owned.add(name);
          } else {
            // Keep the original parameter visible to the capability check.
            assigned.delete(name);
          }
        });
      }
      // Lean array updates rebind the array, even for indexed writes.
      if (id === 'lean') {
        for (const identifier of stored) {
          assigned.add(identifier);
        }
      } else if (id === 'ada') {
        // Ada array writes need a local value. Map operations mutate the
        // collection behind an integer handle, leaving the handle intact.
        for (const { name, type, passing } of item.parameters) {
          if (
            stored.has(name) &&
            passing !== 'mutable-reference' &&
            ['array', 'array<integer>', 'array<real>', 'array<text>'].includes(
              type
            )
          ) {
            assigned.add(name);
          }
        }
      } else if (['rust', 'swift', 'nim'].includes(id)) {
        for (const identifier of stored) {
          if (
            !item.parameters.some(
              (p) => p.name === identifier && p.passing === 'mutable-reference'
            )
          ) {
            assigned.add(identifier);
          }
        }
      }
      const source = (parameter) =>
        owned.has(parameter.name) ||
        (assigned.has(parameter.name) && immutable === 'renamed')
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

// A target can merge two otherwise reversible spellings, such as dogCount
// and dogcount. Compare names after applying the target's reserved words.
function spellFoldedBindings(program, syntax) {
  // Nim ignores underscores. Fixed-width scalar codes keep adjacent
  // digits unambiguous even when a compiler drops the separators.
  const nim = syntax.id === 'nim';
  const fold = nim
    ? (name) => name.toLowerCase().replaceAll('_', '')
    : (name) => name.toLowerCase();
  const prefix = nim ? 'utid' : 'utid_';
  const width = nim ? 6 : 1;
  const functions = new Set(program.functions.map((item) => item.name));
  const names = new Map();
  const used = new Set();
  const collisions = new Set();
  for (const id of declaredNames(program)) {
    const role = functions.has(id) ? 'function' : 'variable';
    const spelled = spellName(id, namingConvention(syntax, role));
    const name = avoidReserved(
      asciiName(spelled, syntax.id, syntax),
      syntax.id
    );
    const key = fold(name);
    if (used.has(key)) {
      collisions.add(key);
    }
    used.add(key);
    names.set(id, name);
  }
  return renameDeclared(program, (id) => {
    const name = names.get(id);
    const key = fold(name);
    return key.startsWith(prefix) ||
      collisions.has(key) ||
      /^[^\p{ASCII}]$/u.test(id) ||
      (/^\p{ASCII}+$/u.test(id) &&
        neutralName(restoreReserved(name, syntax.id)) !== id)
      ? encodedSymbol(id, width)
      : name;
  });
}

// Spell every declared name in the target's naming convention.
export function spellNames(program, { from, to, target }) {
  const syntax = languageSyntax(to);
  const scoped = functionScope(program, from, to);
  if (foldedBindings.has(to)) {
    return spellFoldedBindings(scoped, syntax);
  }
  return renameDeclared(scoped, (identifier, role) => {
    // Transliterating a mathematical letter could merge Δ with D or δ with d.
    if (
      ['c', 'cpp', 'perl'].includes(to) &&
      /^[^\p{ASCII}]$/u.test(identifier)
    ) {
      return identifier;
    }
    const spelled = spellName(identifier, namingConvention(syntax, role));
    // Preserve mathematical letters and escape the marker itself on ASCII targets.
    const name =
      syntax.machine ||
      ['elixir', 'kova', 'blood'].includes(to) ||
      ((['objc', 'bash', 'matlab', 'gml', 'dart', 'lua', 'r', 'zig'].includes(
        to
      ) ||
        target === 'python@2') &&
        (/[^\p{ASCII}]/u.test(spelled) || spelled.startsWith('utid_')))
        ? machineSymbol(identifier, spelled)
        : asciiName(spelled, to, syntax);
    // Ruby and Crystal treat an initial capital as a constant, even in a method.
    if (['ruby', 'crystal'].includes(to) && /^_*\p{Lu}/u.test(name)) {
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
  });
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

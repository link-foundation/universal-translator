import { lowerArrayReturns, raiseArrayReturns } from './array-returns.js';
import { planReduction } from '../meta/real-reductions.js';
// Arrays of integers in the meta language (see meta.js): the rules that read
// each language's array spellings into ArrayLiteral, NewArray, Index and
// Length, and the rules that move between NewArray and the fill loop that
// languages without a filled array constructor write instead.

import { languageSyntax } from './languages.js';
import { javaIndexOperand } from './wide-accumulators.js';
import { declaredNames, spellName, forEachNamePart } from './names.js';
import { librarySpellings } from '../meta/ontology.js';
import { overloadedLength } from '../meta/library-members.js';
import { freshName, usedNames } from '../meta/for-each.js';
import {
  mapOrigins,
  inheritOrigin,
  sourceOrigin,
  withOrigin,
} from '../translation/source-origins.js';
import {
  block,
  essence,
  name,
  node,
  number,
  offset,
  rewrite,
  text,
  walk,
} from '../meta/tree.js';

export { offset };

// Languages that index with parentheses, like a call: a(i).
export const parenthesesIndex = new Set([
  'scala',
  'matlab',
  'fortran',
  'vb',
  'ada',
]);

// C leaves the order of initializer expressions unspecified. A function
// call can be interleaved with constants, but not with another computation.
export function cRealElements(elements) {
  const computed = elements.filter((part) => part.kind !== 'Number');
  let valid = elements.length > 0;
  for (const element of elements) {
    walk(element, (part) => {
      if (part.kind === 'Number') {
        valid &&= Number.isFinite(Number(part.value));
      } else if (part.kind === 'Call') {
        valid &&= computed.length === 1;
      } else {
        valid &&= ['Name', 'Index', 'Binary', 'Unary'].includes(part.kind);
      }
    });
  }
  return valid;
}

// The index of the first element: 0, or 1 in Lua, Julia, R, Fortran and
// MATLAB.
export const arrayBase = (syntax) => syntax.arrayBase ?? 0;

export const isArrayValue = (value) =>
  value?.kind === 'ArrayLiteral' || value?.kind === 'NewArray';

// Keep both operands outside the loop. This also works inside another
// expression, where introducing a preceding statement could reorder calls.
export function goFillFunction(element) {
  return `func(utN int, utV ${element}) []${element} { utA := make([]${element}, utN); for utI := range utA { utA[utI] = utV }; return utA }`;
}

// Int64.new widens integer array elements but truncates real arguments.
export function checkCrystalConversions(program) {
  return rewrite(program, (item) => {
    if (item.kind !== 'Call' || item.callee !== 'Int64.new') {
      return item;
    }
    const [operand] = item.arguments;
    if (item.arguments.length !== 1 || operand.type !== 'integer') {
      throw new TypeError('Int64.new needs one integer operand');
    }
    return operand;
  });
}

// With one argument the JS constructor distinguishes a numeric length
// from an initial element. A complete fill replaces that one element.
// Only discard an argument whose evaluation has no observable effects.
export function checkFilledArrayLengths(program) {
  return rewrite(program, (current) => {
    if (current.kind !== 'NewArray') {
      return current;
    }
    const { length } = current;
    if (!length.type || ['integer', 'real'].includes(length.type)) {
      return current;
    }
    if (
      !['Name', 'Text', 'Boolean'].includes(length.kind) ||
      length.name?.includes('.')
    ) {
      throw new TypeError(
        'Cannot discard evaluation of the initial Array element'
      );
    }
    return { ...current, length: { ...number(1), type: 'integer' } };
  });
}

const sameExpression = (left, right) =>
  JSON.stringify(essence(left)) === JSON.stringify(essence(right));

const mentions = (tree, identifier) => {
  let found = false;
  walk(tree, (current) => {
    if (current.kind === 'Name' && current.name === identifier) {
      found = true;
    }
  });
  return found;
};

// ---------------------------------------------------------------------------
// Reading: library spellings of the array concepts
// ---------------------------------------------------------------------------

const call = (expression, callee, count) =>
  expression.kind === 'Call' &&
  expression.callee === callee &&
  (count === undefined || expression.arguments.length === count);

const isNumber = (expression, value) =>
  expression?.kind === 'Number' && expression.value === value;

// How each language creates an array with a call: the meta node, or
// undefined when the expression is something else.
function filledList(expression, callee) {
  return call(expression, callee, 2)
    ? node('NewArray', {
        length: expression.arguments[0],
        fill: expression.arguments[1],
      })
    : undefined;
}
const constructors = {
  javascript(expression) {
    const [made, fill] = expression.arguments ?? [];
    return call(expression, '.fill', 2) &&
      (call(made, 'new Array', 1) || call(made, 'Array', 1))
      ? node('NewArray', { length: made.arguments[0], fill })
      : undefined;
  },
  python(expression) {
    const { operator, left, right } = expression;
    return expression.kind === 'Binary' &&
      operator === 'multiply' &&
      left.kind === 'ArrayLiteral' &&
      left.elements.length === 1
      ? node('NewArray', { length: right, fill: left.elements[0] })
      : undefined;
  },
  blood: (expression) => filledList(expression, 'Vec.filled'),
  kova: (expression) => filledList(expression, 'List.filled'),
  elixir: (expression) =>
    call(expression, 'List.duplicate', 2)
      ? node('NewArray', {
          length: expression.arguments[1],
          fill: expression.arguments[0],
        })
      : undefined,
  ruby: (expression) =>
    call(expression, 'Array.new', 2)
      ? node('NewArray', {
          length: expression.arguments[0],
          fill: expression.arguments[1],
        })
      : undefined,
  php(expression) {
    // PHP 5 writes the literal [1, 2] as array(1, 2).
    if (call(expression, 'array')) {
      return node('ArrayLiteral', { elements: expression.arguments });
    }
    return call(expression, 'array_fill', 3) &&
      isNumber(expression.arguments[0], 0)
      ? node('NewArray', {
          length: expression.arguments[1],
          fill: expression.arguments[2],
        })
      : undefined;
  },
  go: (expression) =>
    call(expression, 'make', 2) && expression.arguments[0].kind === 'ArrayType'
      ? node('NewArray', {
          length: expression.arguments[1],
          fill: zeroValue(expression.arguments[0].type),
        })
      : undefined,
  kotlin: (expression) =>
    call(expression, 'arrayOf') ||
    call(expression, 'intArrayOf') ||
    call(expression, 'longArrayOf') ||
    call(expression, 'doubleArrayOf')
      ? node('ArrayLiteral', { elements: expression.arguments })
      : undefined,
  dart(expression) {
    if (!call(expression, 'List.filled')) {
      return undefined;
    }
    const [length, fill, option] = expression.arguments;
    if (
      expression.arguments.length === 2 ||
      (expression.arguments.length === 3 &&
        option.kind === 'NamedArgument' &&
        option.name === 'growable' &&
        option.value.kind === 'Boolean')
    ) {
      return node('NewArray', {
        length,
        fill,
        growable: option?.value.value ?? false,
      });
    }
    return undefined;
  },
  scala: (expression) =>
    call(expression, 'Array')
      ? node('ArrayLiteral', { elements: expression.arguments })
      : undefined,
  julia: (expression) =>
    call(expression, 'fill', 2)
      ? node('NewArray', {
          length: expression.arguments[1],
          fill: expression.arguments[0],
        })
      : undefined,
  r(expression) {
    if (call(expression, 'c')) {
      return node('ArrayLiteral', { elements: expression.arguments });
    }
    return call(expression, 'rep', 2)
      ? node('NewArray', {
          length: expression.arguments[1],
          fill: expression.arguments[0],
        })
      : undefined;
  },
  nim: (expression) =>
    call(expression, 'newSeqWith', 2)
      ? node('NewArray', {
          length: expression.arguments[0],
          fill: expression.arguments[1],
        })
      : undefined,
  fortran: (expression) =>
    call(expression, 'spread', 3) && isNumber(expression.arguments[1], 1)
      ? node('NewArray', {
          length: expression.arguments[2],
          fill: expression.arguments[0],
        })
      : undefined,
  // Pascal: SetLength(a, n) on a fresh or reset array initializes n zeros.
  pascal(statement) {
    const made = statement.expression;
    return statement.kind === 'Evaluate' &&
      made.kind === 'Call' &&
      made.callee.toLowerCase() === 'setlength' &&
      made.arguments.length === 2 &&
      made.arguments[0].kind === 'Name'
      ? node('Assignment', {
          name: made.arguments[0].name,
          operator: '=',
          value: node('NewArray', {
            length: made.arguments[1],
            fill:
              made.arguments[0].type === 'array<real>'
                ? { ...number(0), type: 'real' }
                : number(0),
          }),
        })
      : undefined;
  },
  matlab: (expression) => {
    if (
      !call(expression, 'repmat', 3) ||
      !isNumber(expression.arguments[1], 1)
    ) {
      return;
    }
    const [fill, , length] = expression.arguments;
    if (fill.kind === 'ArrayLiteral' && fill.type === 'array<text>') {
      return fill.elements.length === 1
        ? node('NewArray', { length, fill: fill.elements[0], type: fill.type })
        : undefined;
    }
    return node('NewArray', { length, fill });
  },
};
constructors.typescript = constructors.javascript;
// GameMaker Language: array_create(n, fill).
constructors.gml = (expression) =>
  call(expression, 'array_create', 2)
    ? node('NewArray', {
        length: expression.arguments[0],
        fill: expression.arguments[1],
      })
    : undefined;
constructors.groovy = constructors.python;

function arrayBinding(current, returningArrays) {
  return (
    ['Declaration', 'Assignment'].includes(current.kind) &&
    (isArrayValue(current.value) ||
      (current.value?.kind === 'Call' &&
        returningArrays.has(current.value.callee)) ||
      [
        'ReadFileBytes',
        'ReadFileLines',
        'ListDirectory',
        'ProcessArguments',
      ].includes(current.value?.kind) ||
      current.type?.startsWith('array'))
  );
}

// A fragment may index an array it does not declare. Preserve that evidence
// for overloaded length expressions while leaving declared values to typing.
function arrayNames(scope, fixedArrays, language, returningArrays) {
  const known = new Set();
  const indexed = new Set();
  const bindings = new Set();
  // C++ string and vector parameters both support indexing and size().
  // Parameter records lack a node kind here, so walk cannot collect them.
  if (language === 'cpp') {
    for (const fn of scope.functions) {
      for (const parameter of fn.parameters) {
        bindings.add(parameter.name);
      }
    }
  }
  for (const parameter of scope.parameters ?? []) {
    bindings.add(parameter.name);
    if (parameter.type?.startsWith('array')) {
      known.add(parameter.name);
    }
  }
  walk(scope, (current) => {
    if (current.cppFixedArray) {
      fixedArrays.add(current.name);
    }
    if (['Declaration', 'Assignment', 'Parameter'].includes(current.kind)) {
      bindings.add(current.name);
    }
    if (['CountingLoop', 'ForEach', 'Query'].includes(current.kind)) {
      bindings.add(current.variable);
    }
    if (arrayBinding(current, returningArrays)) {
      known.add(current.name);
    }
    if (current.kind === 'Index' && current.array?.kind === 'Name') {
      indexed.add(current.array.name);
    }
    if (current.kind === 'IndexAssignment') {
      indexed.add(current.name);
    }
    // Fortran: size(a, kind=8) only measures arrays.
    const [first, second] = current.kind === 'Call' ? current.arguments : [];
    if (
      current.callee === 'size' &&
      first?.kind === 'Name' &&
      second?.kind === 'NamedArgument'
    ) {
      known.add(first.name);
    }
  });
  for (const owner of indexed) {
    known.add(owner);
  }
  const unbound = new Set([...indexed].filter((owner) => !bindings.has(owner)));
  return { known, unbound, bindings };
}

// The native member keeps its return type and follows renames of its receiver.
function fixedArrayCall(expression, fixedArrays) {
  if (fixedArrays.size === 0 || expression.kind !== 'Call') {
    return undefined;
  }
  const dot = expression.callee.lastIndexOf('.');
  const owner = expression.callee.slice(0, dot);
  return dot > 0 && fixedArrays.has(owner)
    ? node('Call', {
        callee: expression.callee.slice(dot),
        arguments: [name(owner), ...expression.arguments],
      })
    : undefined;
}

// The array a member spelling such as `a.length` or `a.len()` names.
function memberArray(spelling, arrays, form, language) {
  const dot = spelling.lastIndexOf('.');
  const owner = spelling.slice(0, dot);
  const member = spelling.slice(dot + 1);
  return dot > 0 &&
    librarySpellings('library-array-length', form, language).includes(member) &&
    lengthReceiver(arrays, owner, form, member, language)
    ? owner
    : undefined;
}

function lengthReceiver(arrays, owner, form, member, language) {
  return overloadedLength(form, member, language)
    ? arrays.unbound.has(owner) &&
        (form !== 'call' || !arrays.bindings.has(member))
    : arrays.known.has(owner);
}

function arrayLengthCall({ callee, arguments: args }, language) {
  if (args.length === 1) {
    const spelling = language === 'pascal' ? callee.toLowerCase() : callee;
    return librarySpellings('library-array-length', 'call', language).includes(
      spelling
    );
  }
  // Fortran asks for the size as an integer(8): size(a, kind=8).
  return (
    language === 'fortran' &&
    callee === 'size' &&
    args[1]?.kind === 'NamedArgument'
  );
}

function lengthOf(expression, arrays, functions, language) {
  const length = (owner) => node('Length', { array: name(owner) });
  if (expression.kind === 'Name') {
    const owner = memberArray(expression.name, arrays, 'property', language);
    return owner && length(owner);
  }
  if (expression.kind !== 'Call') {
    return undefined;
  }
  const [first] = expression.arguments;
  if (expression.arguments.length === 0) {
    // Kotlin array size is a nonnegative Int. Widening it to Long is exact.
    if (language === 'kotlin' && expression.callee.endsWith('.size.toLong')) {
      const owner = memberArray(
        expression.callee.slice(0, -'.toLong'.length),
        arrays,
        'property',
        language
      );
      return owner && length(owner);
    }
    const owner = memberArray(expression.callee, arrays, 'method', language);
    return owner && length(owner);
  }
  return arrayLengthCall(expression, language) &&
    !functions.has(expression.callee) &&
    first?.kind === 'Name' &&
    lengthReceiver(arrays, first.name, 'call', expression.callee, language)
    ? length(first.name)
    : undefined;
}

// C: sizeof a / sizeof a[0].
function sizeOfLength(expression) {
  const { operator, left, right } = expression;
  if (
    expression.kind === 'Binary' &&
    operator === 'divide' &&
    left.kind === 'SizeOf' &&
    right.kind === 'SizeOf' &&
    left.operand.kind === 'Name' &&
    right.operand.kind === 'Index' &&
    right.operand.array.name === left.operand.name
  ) {
    return node('Length', { array: left.operand });
  }
  return undefined;
}

// Read every array spelling of the source language into the meta nodes.
// Constructors come first, so that the names they declare are known when
// `a.length` or, where parentheses index (Scala, MATLAB, Fortran, Visual
// Basic, Ada), `a(i)` is read.
const realArrayConversions = {
  ada: 'long_float',
  go: 'float64',
  lean: 'Float.ofInt',
  nim: 'float',
  swift: 'Double',
};

function preserveListLiteral(value, language) {
  // A Python list retains each literal's numeric kind even when a
  // later call infers a homogeneous real array for static targets.
  if (
    language === 'python' &&
    value.kind === 'Number' &&
    value.type !== 'real' &&
    sourceOrigin(value)
  ) {
    withOrigin(value, { ...sourceOrigin(value), pythonInteger: true });
  }
}

function arrayOperand(value, language) {
  preserveListLiteral(value, language);
  const conversion = realArrayConversions[language];
  if (
    value.kind === 'Call' &&
    value.arguments.length === 1 &&
    (value.callee === conversion ||
      (language === 'ada' && value.callee.toLowerCase() === conversion))
  ) {
    return inheritOrigin(value.arguments[0], value);
  }
  if (['dart', 'kotlin'].includes(language) && value.kind === 'Call') {
    if (value.callee === '.toDouble' && value.arguments.length === 1) {
      return inheritOrigin(value.arguments[0], value);
    }
    if (value.callee.endsWith('.toDouble') && value.arguments.length === 0) {
      return inheritOrigin(
        name(value.callee.slice(0, -'.toDouble'.length)),
        value
      );
    }
  }
  return value;
}

function realArrayOperands(current, language) {
  if (current.kind === 'ArrayLiteral') {
    const elements = current.elements.map((value) =>
      arrayOperand(value, language)
    );
    return elements.some((value, index) => value !== current.elements[index])
      ? { ...current, elements, type: 'array<real>' }
      : undefined;
  }
  if (current.kind === 'NewArray' || current.kind === 'IndexAssignment') {
    const field = current.kind === 'NewArray' ? 'fill' : 'value';
    const value = arrayOperand(current[field], language);
    return value === current[field]
      ? undefined
      : {
          ...current,
          [field]: value,
          ...(field === 'fill' ? { type: 'array<real>' } : {}),
        };
  }
  return undefined;
}

// Preserve overloaded array/string calls before neutral names can turn
// a local len_ or length_ into the built-in's spelling.
function unshadowedLength(program, language) {
  const member = { go: 'len', julia: 'length' }[language];
  return member && !declaredNames(program).has(member) ? member : undefined;
}

function preserveLength(current, member) {
  return member && current.kind === 'Call' && current.callee === member
    ? { ...current, sourceMember: member }
    : current;
}

// MATLAB uses a(i) for both calls and subscripts. Only assume a parameter
// is an array if every direct caller supplies a known array in that slot.
function matlabParameters(program, returning) {
  const slots = new Map();
  for (const scope of [...program.functions, program.main].filter(Boolean)) {
    const { known } = arrayNames(scope, new Set(), 'matlab', returning);
    walk(scope, (item) => {
      if (item.kind === 'Call') {
        const prior = slots.get(item.callee);
        slots.set(
          item.callee,
          item.arguments.map(
            (arg, i) =>
              (!prior || prior[i]) &&
              (isArrayValue(arg) ||
                (arg.kind === 'Name' && known.has(arg.name)))
          )
        );
      }
    });
  }
  return slots;
}

export function recognizeArrays(program, { from } = {}) {
  if (!from) {
    return program;
  }
  const syntax = languageSyntax(from);
  // A version of a language (python@2) builds arrays like the language,
  // unless it has constructors of its own (GameMaker Language).
  const language = constructors[syntax.id] ? syntax.id : syntax.family;
  const shadowed =
    ['javascript', 'typescript'].includes(language) &&
    declaredNames(program).has('Array');
  const construct = !shadowed && constructors[language];
  const bindings = librarySpellings(
    'library-array-construction',
    'call',
    language
  );
  const builtinLength = unshadowedLength(program, language);
  const kotlinNames = language === 'kotlin' && declaredNames(program);
  const constructed = construct
    ? rewrite(program, (current) => {
        const callee = current.callee ?? current.expression?.callee;
        if (kotlinNames && kotlinNames.has(callee)) {
          return current;
        }
        const spelling =
          syntax.id === 'pascal' ? callee?.toLowerCase() : callee;
        return !spelling || bindings.includes(spelling)
          ? (construct(current) ?? current)
          : current;
      })
    : program;
  const returningArrays = new Set(
    program.functions
      .filter((item) => item.returnType?.startsWith('array'))
      .map((item) => item.name)
  );
  const fixedArrays = new Set();
  const functions = new Set(program.functions.map((item) => item.name));
  const base = arrayBase(syntax);
  // A callback in one function may share a name with an array in
  // another. Resolve subscripts before recognizing array fill loops.
  const slots =
    syntax.id === 'matlab' && matlabParameters(constructed, returningArrays);
  const scan = (scope) => {
    const arrays = arrayNames(scope, fixedArrays, syntax.id, returningArrays);
    if (slots && scope.parameters) {
      const incoming = slots.get(scope.name);
      scope.parameters.forEach((param, i) => {
        if (incoming?.[i]) {
          arrays.known.add(param.name);
        }
      });
    }
    const subscripts = parenthesesIndex.has(syntax.id)
      ? arrays.known
      : new Set();
    return rewrite(scope, (current) => {
      const typed = realArrayOperands(current, syntax.family ?? syntax.id);
      if (typed) {
        return typed;
      }
      // Scala indexes with an Int: a(i.toInt).
      if (current.kind === 'Name' && current.name.endsWith('.toInt')) {
        return name(current.name.slice(0, -'.toInt'.length));
      }
      if (current.kind === 'Method' && current.name === 'toInt') {
        return current.receiver;
      }
      const recognized =
        fixedArrayCall(current, fixedArrays) ??
        lengthOf(current, arrays, functions, syntax.family ?? syntax.id) ??
        sizeOfLength(current);
      if (recognized) {
        return recognized;
      }
      if (
        current.kind === 'Call' &&
        subscripts.has(current.callee) &&
        !functions.has(current.callee) &&
        current.arguments.length === 1
      ) {
        return node('Index', {
          array: name(current.callee),
          index: offset(current.arguments[0], -base),
        });
      }
      return preserveLength(current, builtinLength);
    });
  };
  if (!['scala', 'vb', 'ada', 'pascal', 'matlab'].includes(syntax.id)) {
    return scan(constructed);
  }
  return inheritOrigin(
    {
      ...constructed,
      functions: constructed.functions.map(scan),
      main: constructed.main && scan(constructed.main),
    },
    constructed
  );
}

// ---------------------------------------------------------------------------
// Fill loops
// ---------------------------------------------------------------------------

// The loop `for i in 0..n: a[i] = v` right after `a = NewArray(n, 0)` (or
// after `a = []` where an array grows as it is filled) is the array
// `NewArray(n, v)` written at a lower level.
function isFillLoop(loop) {
  return (
    loop?.kind === 'CountingLoop' &&
    !loop.step &&
    isNumber(loop.start, 0) &&
    loop.body.statements.length === 1
  );
}

// `a[i] = v` with v free of both the array and the loop variable.
function storesEachSlot(store, array, variable, checked = false) {
  if (store.kind !== 'IndexAssignment') {
    return false;
  }
  const index = checked
    ? (javaIndexOperand(store.index) ?? store.index)
    : store.index;
  return (
    store.name === array &&
    index.kind === 'Name' &&
    index.name === variable &&
    (!checked || callFree(store.value)) &&
    !mentions(store.value, variable) &&
    !mentions(store.value, array)
  );
}

function zeroValue(type) {
  if (type === 'array<text>') {
    return text('');
  }
  return type === 'array<real>' ? { ...number(0), type: 'real' } : number(0);
}

const emptyText = (fill) => fill?.kind === 'Text' && fill.value === '';
// Kotlin calls an array initializer once per index. Its implicit "it"
// shadows outer variables, so it cannot describe a repeated value.
export const kotlinTextFill = (fill) =>
  fill.kind === 'Text' || (fill.kind === 'Name' && fill.name !== 'it');

const simpleText = (fill) => ['Name', 'Text'].includes(fill?.kind);

const defaultText = (fill) => emptyText(fill) || fill?.kind === 'Null';

const zeroArray = (created) =>
  created?.kind === 'NewArray' &&
  (isNumber(created.fill, 0) || defaultText(created.fill));

function filledArray(declaration, loop, java) {
  const created = declaration?.value;
  const empty =
    created?.kind === 'ArrayLiteral' && created.elements.length === 0;
  const zero = zeroArray(created);
  if (declaration?.kind !== 'Declaration' || !(empty || zero)) {
    return undefined;
  }
  if (!isFillLoop(loop)) {
    return undefined;
  }
  const [store] = loop.body.statements;
  // A call in a loop executes once per slot, not once for the whole array.
  if (defaultText(created.fill) && !simpleText(store.value)) {
    return undefined;
  }
  const array = declaration.name;
  // Match a checked allocation and a checked store before mutability
  // inference. Keep the allocation conversion for the type checker.
  const size = java && javaIndexOperand(created.length);
  const ends = (end) =>
    (end.kind === 'Length' && end.array.name === array) ||
    (zero && sameExpression(end, created.length)) ||
    (size && callFree(size) && sameExpression(end, size)) ||
    (empty && !mentions(end, array));
  if (
    !storesEachSlot(store, array, loop.variable, Boolean(size)) ||
    !ends(loop.end)
  ) {
    return undefined;
  }
  return {
    ...declaration,
    value: node('NewArray', {
      length: zero ? created.length : loop.end,
      fill: store.value,
    }),
  };
}

// The array isn't typed yet, so the reader may still represent its length
// as a dotted name. A computed size must not be evaluated a second time.
function completeSparseFill(length, end, array) {
  if (length.kind === 'Number') {
    if (
      !Number.isInteger(length.value) ||
      length.value < 0 ||
      length.value > 0xffff_ffff
    ) {
      return false;
    }
    if (isNumber(end, length.value)) {
      return true;
    }
  }
  return (
    (end.kind === 'Name' && end.name === `${array}.length`) ||
    (end.kind === 'Length' && end.array.name === array)
  );
}

// ES5's constructor leaves holes. Only a complete literal fill may turn
// those holes into values, and the function-scoped counter must stay private.
function sparseFill(declaration, loop) {
  const created = declaration?.value;
  if (
    declaration?.kind !== 'Declaration' ||
    !created ||
    !call(created, 'new Array', 1) ||
    !isFillLoop(loop)
  ) {
    return undefined;
  }
  const [length] = created.arguments;
  const [store] = loop.body.statements;
  if (
    !completeSparseFill(length, loop.end, declaration.name) ||
    !['Number', 'Text'].includes(store.value?.kind) ||
    !storesEachSlot(store, declaration.name, loop.variable)
  ) {
    return undefined;
  }
  return {
    ...declaration,
    value: node('NewArray', { length, fill: store.value }),
  };
}

function freshEs5FillCounter(program) {
  const used = new Set();
  forEachNamePart(program, (part) => used.add(spellName(part, 'camel')));
  // Use a separate name from the counters introduced by for-each lowering.
  const base = 'array-fill-index';
  let candidate = base;
  for (let suffix = 2; used.has(spellName(candidate, 'camel')); suffix += 1) {
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

function privateFillCounters(program) {
  const remaining = new Map();
  walk(program, (current) => {
    if (current.kind === 'Block') {
      for (let index = 1; index < current.statements.length; index += 1) {
        const loop = current.statements[index];
        if (sparseFill(current.statements[index - 1], loop)) {
          // The loop declares the counter and references it as the slot.
          remaining.set(loop.variable, (remaining.get(loop.variable) ?? 0) + 2);
        }
      }
    }
  });
  if (!remaining.size) {
    return new Set();
  }
  const observable = new Set([
    'Array',
    'eval',
    'Function',
    'this',
    'window',
    'global',
    'globalThis',
    'self',
  ]);
  let observableGlobals = false;
  forEachNamePart(program, (part) => {
    if (observable.has(part)) {
      observableGlobals = true;
    }
    if (remaining.has(part)) {
      remaining.set(part, remaining.get(part) - 1);
    }
  });
  if (observableGlobals) {
    return new Set();
  }
  return new Set(
    [...remaining].filter(([, count]) => count === 0).map(([name]) => name)
  );
}

export function raiseArrayFills(program, { from } = {}) {
  const java = from?.split('@')[0] === 'java';
  const counters =
    from?.split('@')[0] === 'javascript' ? privateFillCounters(program) : null;
  const raised = rewrite(program, (current) => {
    if (current.kind !== 'Block') {
      return current;
    }
    const statements = [];
    for (const statement of current.statements) {
      const previous = statements.at(-1);
      const filled =
        (counters?.has(statement.variable) &&
          sparseFill(previous, statement)) ||
        filledArray(previous, statement, java);
      if (filled) {
        statements[statements.length - 1] = filled;
      } else {
        statements.push(statement);
      }
    }
    return { ...current, statements };
  });
  return raiseArrayReturns(
    raised,
    from === 'javascript@es5' ? from : from?.split('@')[0]
  );
}

const callFree = (expression) => {
  let free = true;
  walk(expression, (current) => {
    if (current.kind === 'Call') {
      free = false;
    }
  });
  return free;
};

function needsFillLoop(created, style, to) {
  if (created?.kind !== 'NewArray') {
    return false;
  }
  if (to === 'go' && !['Number', 'Name', 'Text'].includes(created.fill.kind)) {
    return false;
  }
  if (['java', 'csharp'].includes(to) && created.type === 'array<text>') {
    return simpleText(created.fill);
  }
  if ((to === 'go' || to === 'd') && created.type === 'array<text>') {
    return simpleText(created.fill) && !emptyText(created.fill);
  }
  // D initializes floating-point elements to NaN, including in new arrays.
  if (to === 'd' && created.type === 'array<real>') {
    return true;
  }
  return style !== 'nonzero' || !isNumber(created.fill, 0);
}

// Languages without a filled array constructor (C, Java, Go, Pascal, Lua,
// Bash and others, as `arrayFill` in languages.js says) create the array
// and fill it with a counting loop. "always": the new array holds no
// values yet (C's variable-length arrays); "nonzero": it starts with
// zeros; "empty": the array is empty and grows as the loop fills it.
export function expandArrayFills(program, { to, target = to }) {
  if (to === 'bash' && planReduction(program)) {
    return program;
  }
  program = lowerArrayReturns(
    program,
    target === 'javascript@es5' ? target : to
  );
  const style = languageSyntax(target).arrayFill;
  if (!style) {
    return program;
  }
  const es5 = target === 'javascript@es5';
  let es5Counter;
  const expand = (body, parameters) => {
    let variable;
    return rewrite(body, (current) => {
      if (current.kind !== 'Block') {
        return current;
      }
      const statements = current.statements.flatMap((statement) => {
        const created = statement.kind === 'Declaration' && statement.value;
        if (!needsFillLoop(created, style, to)) {
          return [statement];
        }
        variable ??= es5
          ? (es5Counter ??= freshEs5FillCounter(program))
          : freshName(usedNames(body, parameters));
        const empty = style === 'empty';
        const declaration = {
          ...statement,
          value: empty
            ? node('ArrayLiteral', { elements: [], type: created.type })
            : {
                ...created,
                fill:
                  ['java', 'csharp'].includes(to) &&
                  created.type === 'array<text>'
                    ? node('Null')
                    : zeroValue(created.type),
              },
        };
        const end =
          empty ||
          (es5 ? created.length.kind === 'Number' : callFree(created.length))
            ? created.length
            : node('Length', {
                array: name(statement.name),
                type: 'integer',
              });
        const loop = node('CountingLoop', {
          variable,
          start: number(0),
          end,
          body: block([
            node('IndexAssignment', {
              name: statement.name,
              index: name(variable),
              value: created.fill,
            }),
          ]),
        });
        return [
          inheritOrigin(declaration, statement),
          inheritOrigin(loop, statement),
        ];
      });
      return { ...current, statements };
    });
  };
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => ({
      ...item,
      body: expand(item.body, item.parameters),
    })),
    main: expand(program.main, []),
  };
}

// A subscript on a computed value must emit the entire receiver, even
// when it has a name of its own (e.g. a tuple field).
export function computedArray(kind) {
  return [
    'Call',
    'Index',
    'ArrayLiteral',
    'RattleSlice',
    'RattleRepeat',
    'RattleBytes',
    'RattleGenericCall',
    'RattleMethodCall',
    'RattleProjection',
    'RattleDeref',
    'RustBorrow',
  ].includes(kind);
}

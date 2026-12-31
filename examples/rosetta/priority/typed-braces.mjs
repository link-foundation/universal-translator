import {
  defaultFill,
  emptyTextArray,
  resolveEmptyArrays,
  uninitializedArray,
} from './typed-arrays.mjs';
// Compile the CPython fixture grammar independently of either translator.
// Bind the recipe's local variable names and function results
// by propagating types through calls until the declarations stabilize.
import { cProgram, cArguments } from './typed-c.mjs';
import { nameTemporaries, scanBindings } from './typed-cpp.mjs';
import { pascalExpression, pascalProgram, pascalIo } from './typed-pascal.mjs';
import {
  fortranExpression,
  fortranProgram,
  fortranBindings,
  separateDraws,
} from './typed-fortran.mjs';
import { vbProgram } from './typed-vb.mjs';
import { nimProgram, nimExpression } from './typed-nim.mjs';
import { scalaProgram, scalaType, scalaIndex } from './typed-scala.mjs';
import { typedAppends } from './typed-growth.mjs';
import { braceLines, range } from './recipe-range.mjs';
import { operation, symbols } from './recipe-operations.mjs';

import {
  BindingConflict,
  wideFileBytes,
  system,
  comparison,
  functions,
  id,
  literal,
  infer,
} from './typed-inference.mjs';
import { scopedLocals, scopedRows } from './recipe-signatures.mjs';
import { expandActions, typedCallbacks } from './typed-callbacks.mjs';

export { infer };

const isSwift = (language) => language === 'swift' || language === 'swift@1';
function linked(key, a, language, value, helpers) {
  if (language === 'fortran') {
    return `${key.replaceAll('-', '_')}(${Object.values(a)
      .map(value)
      .join(', ')})`;
  }
  if (language === 'dart') {
    helpers.set('header', "import 'common_library.dart';");
  }
  if (language === 'nim') {
    helpers.set('header', 'import common_library');
  }
  if (language === 'd') {
    helpers.set('header', 'import common_library;');
  }
  if (language === 'cpp') {
    helpers.set('header', '#include "common_library.hpp"');
    return `${key.replaceAll('-', '_')}(${Object.values(a).map(value).join(', ')})`;
  }

  if (language === 'pascal') {
    return pascalIo(key, a, system[key][1], value, helpers);
  }
  const method = key.replace(/(^|-)([a-z])/gu, (_, sep, l) => l.toUpperCase());
  const name = method[0].toLowerCase() + method.slice(1);
  const prefix =
    language === 'kotlin' ||
    isSwift(language) ||
    (language === 'nim' && ['read-file', 'write-file'].includes(key))
      ? `ut${method}`
      : language === 'csharp'
        ? `global::UniversalTranslator.CommonLibrary.${system[key][1]}.${method}`
        : language === 'd' || language === 'nim' || language === 'dart'
          ? name
          : `CommonLibrary.${name}`;
  return `${prefix}(${Object.values(a).map(value).join(', ')})`;
}

function kotlinType(type) {
  if (type === 'String[]') {
    return 'Array<String>';
  }
  return type[0].toUpperCase() + type.slice(1).replace('[]', 'Array');
}

function typeName(type, language) {
  if (!type) {
    throw new Error('unknown type');
  }
  if (language === 'dart') {
    return type.replace('boolean', 'bool').replace(/^(\w+)\[\]$/u, 'List<$1>');
  }
  if (language === 'd') {
    return type
      .replace('int', 'long')
      .replace('boolean', 'bool')
      .replace('String', 'string');
  }
  if (language === 'groovy') {
    const lists = {
      'int[]': 'List<Long>',
      'double[]': 'List<Double>',
      'String[]': 'List<String>',
      'boolean[]': 'List<Boolean>',
    };
    return lists[type] ?? (type === 'int' ? 'long' : type);
  }
  if (language === 'scala') {
    return scalaType(type);
  }
  if (isSwift(language)) {
    if (type.endsWith('[]')) {
      return `[${typeName(type.slice(0, -2), language)}]`;
    }
    return type === 'boolean' ? 'Bool' : type[0].toUpperCase() + type.slice(1);
  }
  if (language === 'kotlin') {
    return kotlinType(type);
  }
  if (language === 'cpp') {
    const base = type
      .replace('long[]', 'std::int64_t[]')
      .replace('long', 'long long')
      .replace('boolean', 'bool')
      .replace('String', 'std::string');
    return base.endsWith('[]') ? `std::vector<${base.slice(0, -2)}>` : base;
  }
  return language === 'csharp'
    ? type.replace('boolean', 'bool').replace('String', 'string')
    : type;
}

function arrayExpressions(language, spelling, value, index) {
  const swift = isSwift(language),
    kotlin = language === 'kotlin',
    cpp = language === 'cpp',
    cs = language === 'csharp';
  function allocation(a) {
    if (language === 'dart') {
      return `List.filled(${value(a.length)}, ${value(a.fill)}, growable: true)`;
    }
    if (language === 'groovy') {
      return `[${value(a.fill)}] * (${value(a.length)})`;
    }
    if (language === 'scala') {
      return `Array.fill(${scalaIndex(a.length, value)})(${value(a.fill)})`;
    }
    if (swift) {
      const args =
        language === 'swift@1'
          ? `count: ${value(a.length)}, repeatedValue: ${value(a.fill)}`
          : `repeating: ${value(a.fill)}, count: ${value(a.length)}`;
      return `${spelling(['new-array', a])}(${args})`;
    }
    if (kotlin) {
      if (emptyTextArray(a)) {
        return 'arrayOf()';
      }
      const type = spelling(['new-array', a]);
      return `${type}(${index(a.length)}) { ${value(a.fill)} }`;
    }
    if (cpp) {
      throw new Error('expected a vector declaration');
    }
    if (!defaultFill(a)) {
      throw new Error('nonzero fill');
    }
    return `new ${spelling(a.fill)}[${index(a.length)}]`;
  }
  function array(term, elements) {
    const contents = elements.map(value).join(', ');
    if (language === 'scala') {
      return `Array(${contents})`;
    }
    if (swift || ['groovy', 'd', 'dart'].includes(language)) {
      return `[${contents}]`;
    }
    if (cpp) {
      return `{${contents}}`;
    }
    const type = spelling(term);
    if (kotlin) {
      const constructor =
        type === 'Array<String>'
          ? 'array'
          : type[0].toLowerCase() + type.slice(1);
      return `${constructor}Of(${contents})`;
    }
    return `new ${type} { ${contents} }`;
  }
  function length(a) {
    const items = value(a.array);
    if (language === 'd') {
      return `cast(long) ${items}.length`;
    }
    if (language === 'groovy') {
      return `${items}.size()`;
    }
    if (cpp) {
      return `(int) ${items}.size()`;
    }
    return (
      items + (swift ? '.count' : kotlin ? '.size' : cs ? '.Length' : '.length')
    );
  }
  return { allocation, array, length };
}
function integerSuffix(language) {
  if (language === 'c' || language === 'cpp') {
    return 'LL';
  }
  return [
    'java',
    'java@1.4',
    'csharp',
    'kotlin',
    'scala',
    'groovy',
    'd',
  ].includes(language)
    ? 'L'
    : '';
}
function integerDivision(language, left, right) {
  if (language === 'groovy') {
    return `(${left}).intdiv(${right})`;
  }
  return `(${left} ${language === 'dart' ? '~/' : '/'} ${right})`;
}
function numericStyle(language, wide, value, types) {
  const cpp = language === 'cpp';
  const kotlin = language === 'kotlin';
  const suffix = wide ? integerSuffix(language) : '';
  const index = (term) => {
    const source = value(term);
    if (wide && language === 'java@1.4') {
      return `Integer.parseInt(Long.toString(${source}))`;
    }
    return wide && (kotlin || language === 'java')
      ? `Math.toIntExact(${source})`
      : source;
  };
  const spelling = (term) =>
    wide && cpp && types(term) === 'long'
      ? 'std::int64_t'
      : typeName(types(term), language);
  const number = (a) =>
    literal('number', a, wide ? 'machine' : '') === 'int' ? a + suffix : a;
  return { index, number, spelling };
}

function formatValue(term, language, types, value) {
  if (language === 'd') {
    return `text(${value(term)})`;
  }
  if (language === 'cpp') {
    if (term[0] === 'text') {
      return `std::string(${value(term)})`;
    }
    if (['int', 'long'].includes(types(term))) {
      return `std::to_string(${value(term)})`;
    }
    if (types(term) !== 'String') {
      throw new Error('unsupported conversion');
    }
  }
  if (types(term) === 'String') {
    return value(term);
  }
  if (isSwift(language)) {
    return `"\\(${value(term)})"`;
  }
  if (language === 'dart') {
    return `"\${${value(term)}}"`;
  }
  if (language === 'scala') {
    return `String.valueOf(${value(term)})`;
  }
  return `("" + ${value(term)})`;
}

function drawBound(args) {
  const [bound] = args;
  if (
    args.length !== 1 ||
    bound[0] !== 'number' ||
    !/^[1-9]\d*$/u.test(bound[1]) ||
    Number(bound[1]) > 2147483647
  ) {
    throw new Error('Expected a positive integer draw bound');
  }
  return bound[1];
}

function callExpression(a, { language, wide, helpers, comment, value, index }) {
  const scalar = ['scalar-at', 'scalar-slice'].includes(a.callee[1]);
  const target =
    language === 'csharp' && wide && scalar ? 'csharp-wide' : language;
  const fn = operation(a.callee[1], target, helpers, comment);
  if (!/^\w+$/u.test(fn)) {
    throw new Error('unsupported operation');
  }
  const args = a.arguments?.[1] ?? [];
  // A random draw accepts a positive 32-bit literal even in wide recipes.
  if (
    wide &&
    a.callee[1] === 'random-below' &&
    ['java', 'java@1.4', 'csharp', 'kotlin'].includes(language)
  ) {
    return `${fn}(${drawBound(args)})`;
  }
  const rendered = args.map((arg, position) =>
    scalar && position > 0 ? index(arg) : value(arg)
  );
  const result = `${fn}(${rendered.join(', ')})`;
  return wide &&
    language === 'kotlin' &&
    ['scalar-length', 'scalar-compare'].includes(a.callee[1])
    ? `(0L + ${result})`
    : result;
}

function expressions(rows, language, custom, wide = false) {
  const cs = language === 'csharp';
  const cpp = language === 'cpp';
  const kotlin = language === 'kotlin';
  const swift = isSwift(language);
  const types = infer(rows, language, wide);
  const { index, number, spelling } = numericStyle(
    language,
    wide,
    value,
    types
  );
  const joinText = cpp || swift || ['scala', 'd', 'dart'].includes(language);
  const helpers = new Map();
  if (wide && cpp) {
    helpers.set('integer', '#include <cstdint>');
  }
  const comment =
    language === 'nim' ? '#' : language === 'fortran' ? '!' : '//';
  function stringAddition(key, a) {
    return key === 'join' || (key === 'add' && types(a.left) === 'String');
  }
  function concatenate(a, left, right) {
    return language === 'd'
      ? `text(${left}, ${right})`
      : `(${text(a.left)} + ${text(a.right)})`;
  }
  function binary(key, a) {
    const left = value(a.left),
      right = value(a.right);
    if (joinText && stringAddition(key, a)) {
      return concatenate(a, left, right);
    }
    if (key === 'integer-divide') {
      return integerDivision(language, left, right);
    }
    if (key === 'join') {
      return `(${text(a.left)} + ${right})`;
    }
    if (
      key === 'divide' &&
      ['int', 'long'].includes(types(a.left)) &&
      ['int', 'long'].includes(types(a.right))
    ) {
      throw new Error('needs explicit real conversion');
    }
    const op = symbols[key].replace('===', '==').replace('!==', '!=');
    if (
      (!(cs || kotlin) || !['equal', 'not-equal'].includes(key)) &&
      comparison.has(key) &&
      types(a.left) === 'String'
    ) {
      return `(${operation('scalar-compare', language, helpers, comment)}(${
        left
      }, ${right}) ${op} 0)`;
    }
    return `(${left} ${op} ${right})`;
  }
  const text = (term) => formatValue(term, language, types, value);
  const specialize =
    custom ?? { nim: nimExpression, pascal: pascalExpression }[language];
  function value(term) {
    return specialize?.(term, value, types, helpers) ?? basic(term);
  }
  function basic(term) {
    const [key, a] = term;
    if (
      Object.hasOwn(symbols, key) ||
      key === 'integer-divide' ||
      key === 'join'
    ) {
      return binary(key, a);
    }
    switch (key) {
      case 'name':
        return id(term);
      case 'number':
        return number(a);
      case 'text':
        return kotlin || language === 'groovy' || language === 'dart'
          ? JSON.stringify(a).replaceAll('$', () => '\\$')
          : JSON.stringify(a);
      case 'bool':
        return JSON.stringify(a);
      case 'not':
      case 'negate':
        return `(${key === 'not' ? '!' : '-'}(${value(a.operand)}))`;
      case 'format-text':
        return text(a.value);
      default:
        return complex(term);
    }
  }
  const { allocation, array, length } = arrayExpressions(
    language,
    spelling,
    value,
    index
  );
  function complex(term) {
    const [key, a] = term;
    if (Object.hasOwn(system, key)) {
      return linked(key, a, language, value, helpers);
    }
    switch (key) {
      case 'array':
        return array(term, a.elements[1]);
      case 'new-array':
        return allocation(a);
      case 'length':
        // Kotlin's size is an Int even on a LongArray.
        return wide && kotlin ? `(0L + ${length(a)})` : length(a);
      case 'element':
        if (language === 'scala') {
          return `${value(a.array)}(${scalaIndex(a.index, value)})`;
        }
        if (wide && kotlin && types(a.array) === 'int[]') {
          return `(0L + ${value(a.array)}[${index(a.index)}])`;
        }
        return `${value(a.array)}[${index(a.index)}]`;
      case 'call':
      case 'call-without-arguments':
        return callExpression(a, {
          language,
          wide,
          helpers,
          comment,
          value,
          index,
        });
      default:
        throw new Error(`unsupported expression ${key}`);
    }
  }
  return { spelling, value, index, helpers, cs, types };
}
// D initializes new double arrays with NaN. Fill real allocations explicitly,
// including those returned by a function, before reading the first element.
// For zero-initializing dialects, use the allocated array length
// as the loop bound. Only repeat literal fills, never a side-effecting call.
function initializeArrays(rows, language, wide) {
  const domain = wide ? 'machine' : '';
  return rows.flatMap((row, index) => {
    const [depth, key, a] = row;
    if (
      a.value?.[0] !== 'new-array' ||
      !['declare', 'return-value'].includes(key)
    ) {
      return [row];
    }
    const { fill } = a.value[1];
    const kind = literal(...fill, domain);
    const real = language === 'd' && kind === 'double';
    const nonzero =
      kind === 'int' && fill[0] === 'number' && Number(fill[1]) !== 0;
    const text = fill[0] === 'text' && !emptyTextArray(a.value[1]);
    if (!real && !nonzero && !text) {
      return [row];
    }
    const value = real ? a.value : uninitializedArray(a.value[1], text);
    // Leading zeroes distinguish these names from expandSteps counters.
    const prefix = real ? 'pos' : 'pos0';
    const name = a.name ?? ['name', `${prefix}${2 * index}`];
    const variable = ['name', `${prefix}${2 * index + 1}`];
    const end = ['length', { array: name }];
    const steps = [
      [depth, 'declare', { name, value }],
      [depth, 'for', { variable, start: ['number', '0'], end }],
      [depth + 1, 'set-element', { name, index: variable, value: fill }],
    ];
    if (key === 'return-value') {
      steps.push([depth, key, { value: name }]);
    }
    return steps;
  });
}

// The target main routine can host a sole call to a parameterless procedure.
// Recursion requires a separate named function.
export function entryBody(rows) {
  const first = rows[0];
  const last = rows.at(-1);
  if (
    first?.[1] !== 'function-without-parameters' ||
    last[1] !== 'evaluate' ||
    last[2].expression[0] !== 'call-without-arguments' ||
    last[2].expression[1].callee[1] !== first[2].name[1]
  ) {
    return rows;
  }
  const body = rows.slice(1, -1);
  const usesName = (term) =>
    term !== null &&
    typeof term === 'object' &&
    ((term[0] === 'name' && term[1] === first[2].name[1]) ||
      Object.values(term).some(usesName));
  if (
    !body.length ||
    first[0] !== 0 ||
    last[0] !== 0 ||
    body.some(([depth, key]) => depth === 0 || key === 'return-value') ||
    usesName(body)
  ) {
    return rows;
  }
  return body.map(([depth, key, fields]) => [depth - 1, key, fields]);
}

function prepareRows(rows, language, wide, scope = scopedRows) {
  rows = typedCallbacks(rows);
  rows = entryBody(rows);
  if (language !== 'fortran') {
    rows = expandActions(rows, scope);
    if (rows.some(([, , a]) => a.name?.[0] === 'literal-name')) {
      rows = scopedRows(rows, 'encoded');
    }
  }
  rows = resolveEmptyArrays(
    language === 'fortran' ? rows : typedAppends(rows, language)
  );
  if (
    ['java', 'java@1.4', 'csharp', 'csharp@5', 'd', 'pascal', 'vb'].includes(
      language
    )
  ) {
    rows = initializeArrays(rows, language, wide);
  }
  return rows;
}

export function typedSource(rows, language, wide = false) {
  const prepared = prepareRows(rows, language, wide);
  try {
    return renderTyped(prepared, language, wide);
  } catch (error) {
    if (!(error instanceof BindingConflict) || language === 'fortran') {
      throw error;
    }
    // Preserve the original names unless distinct locals share a spelling
    // and cannot share one inferred type. Fortran handles this separately.
    const scoped = prepareRows(rows, language, wide, scopedLocals);
    return renderTyped(scopedLocals(scoped, 'encoded'), language, wide);
  }
}

function renderTyped(rows, language, wide) {
  if (language === 'fortran') {
    return fortranBindings(
      expandSteps(rows, language),
      (statements, literals) =>
        fortranProgram(
          statements,
          expressions(statements, language, (term, ...args) =>
            term[0] === 'name' && literals.has(term[1])
              ? literals.get(term[1])
              : fortranExpression(term, ...args)
          )
        )
    );
  }
  if (language === 'c' || language === 'objc') {
    const bindings = nameTemporaries(
      rows,
      functions,
      cArguments(rows, infer(rows, 'c', wide))
    );
    return cProgram(
      bindings,
      language,
      (custom) => expressions(bindings.statements, 'c', custom, wide),
      wideFileBytes(rows, wide)
    );
  }
  if (language === 'pascal') {
    // Pascal loop variables live in the enclosing procedure. Use private
    // counters even for constant bounds when the recipe reuses a name.
    const expanded = expandSteps(separateDraws(rows), language);
    // A Unicode literal can widen Concat to WideString. Bind it as
    // UTF8String to avoid an implicit, lossy conversion back to bytes.
    const { statements, prototypes } = nameTemporaries(
      expanded,
      functions,
      (kind, text) => kind === 'text' && /[^\p{ASCII}]/u.test(text)
    );
    return pascalProgram(
      statements,
      expressions(statements, language, undefined, wide),
      prototypes
    );
  }
  if (language === 'nim') {
    const expanded = expandSteps(rows, language);
    const { prototypes } = scanBindings(expanded, functions);
    return nimProgram(
      expanded,
      expressions(expanded, language, undefined, wide),
      prototypes
    );
  }
  if (language === 'cpp') {
    const cpp = nameTemporaries(rows, functions);
    return otherSource(cpp.statements, language, cpp, wide);
  }
  if (language === 'vb') {
    const expanded = expandSteps(rows, language);
    return vbProgram(expanded, {
      type: infer(expanded, '', wide),
      system,
      id,
      literal: (key, a) => literal(key, a, wide ? 'machine' : ''),
    });
  }
  if (language === 'scala' || language === 'scala@2.9') {
    const expanded = expandSteps(rows, language);
    return scalaProgram(
      expanded,
      expressions(expanded, 'scala', undefined, wide)
    );
  }
  return otherSource(
    language === 'groovy' ? expandSteps(rows, language) : rows,
    language,
    undefined,
    wide
  );
}

function typedPrint(language, cs, expression, newline) {
  if (language === 'dart') {
    return `${newline ? 'print' : 'stdout.write'}(${expression})`;
  }
  if (language === 'd') {
    return `${newline ? 'writeln' : 'write'}(${expression})`;
  }
  if (language === 'swift') {
    return `print(${expression}${newline ? '' : ', terminator: ""'})`;
  }
  if (['kotlin', 'groovy', 'swift@1'].includes(language)) {
    return `${newline ? 'println' : 'print'}(${expression})`;
  }
  if (language === 'cpp') {
    return `std::cout << ${expression}${newline ? ' << std::endl' : ''}`;
  }
  const method = cs
    ? newline
      ? 'System.Console.WriteLine'
      : 'System.Console.Write'
    : newline
      ? 'System.out.println'
      : 'System.out.print';
  return `${method}(${expression})`;
}

function otherSource(rows, language, cpp, wide) {
  const groovy = language === 'groovy';
  const kotlin = language === 'kotlin';
  const swift = isSwift(language);
  if (
    !swift &&
    !groovy &&
    !kotlin &&
    !['d', 'dart', 'cpp', 'java', 'java@1.4', 'csharp', 'csharp@5'].includes(
      language
    )
  ) {
    throw new Error('Unsupported typed recipe language');
  }
  const { spelling, value, index, helpers, cs } = expressions(
    rows,
    language === 'csharp@5' ? 'csharp' : language,
    undefined,
    wide
  );
  if (kotlin || swift) {
    rows = expandSteps(rows, language);
  }
  const mutable = new Set(
    rows
      .filter(([, key]) => key === 'assign' || (swift && key === 'set-element'))
      .map(([, , a]) => id(a.name))
  );
  // Kotlin and Swift arguments are read-only. Copy only those that are reassigned.
  const parameter = (p) => (mutable.has(id(p)) ? `initial${id(p)}` : id(p));
  function prologue(key, a) {
    // Preserve C++ value semantics for parameters mutated by the sort.
    if (cpp && key === 'function') {
      return a.parameters[1]
        .filter((p) => cpp.writes.has(id(p)))
        .map((p) => `${spelling(p)} ${id(p)} = initial${id(p)};`)
        .join('\n  ');
    }
    if ((kotlin || swift) && key === 'function') {
      return a.parameters[1]
        .filter((p) => mutable.has(id(p)))
        .map((p) => `var ${id(p)} = ${parameter(p)}`)
        .join('\n  ');
    }
  }
  function signature(a) {
    const params = (a.parameters?.[1] ?? []).map((p) => {
      if (swift) {
        return `${language === 'swift' ? '_ ' : ''}${parameter(p)}: ${spelling(p)}`;
      }
      if (cpp && cpp.writes.has(id(p))) {
        return `${spelling(p)} initial${id(p)}`;
      }
      return kotlin
        ? `${parameter(p)}: ${spelling(p)}`
        : `${spelling(p)} ${id(p)}`;
    });
    const name = `${id(a.name)}(${params.join(', ')})`;
    if (swift) {
      return `func ${name} -> ${spelling(a.name)}`;
    }
    if (kotlin) {
      return `fun ${name}: ${spelling(a.name)}`;
    }
    return `${cpp || groovy || language === 'd' || language === 'dart' ? '' : 'static '}${spelling(a.name)} ${name}`;
  }
  function heading(key, a) {
    if (functions.has(key)) {
      return signature(a);
    }
    if (key === 'if' || key === 'while') {
      return `${key} (${value(a.condition)})`;
    }
    if (key === 'else') {
      return key;
    }
    if (key === 'for' || key === 'for-stepped') {
      if (groovy) {
        return `for (${id(a.variable)} in ${value(a.start)}..<${value(a.end ?? a.last[1].left)})`;
      }
      if (swift) {
        return `for ${id(a.variable)} in ${value(a.start)}..<${value(a.end ?? a.last[1].left)}`;
      }
      if (kotlin) {
        return kotlinRange(a, value);
      }
      return range(
        a,
        value,
        wide ? `${spelling(a.variable)} ` : language === 'd' ? 'long ' : 'int '
      );
    }
  }
  function declaration(a) {
    if (kotlin || swift) {
      return `${mutable.has(id(a.name)) ? 'var' : swift ? 'let' : 'val'} ${id(a.name)} = ${value(a.value)}`;
    }
    if (cpp && a.value[0] === 'new-array') {
      const { length, fill } = a.value[1];
      return `${spelling(a.name)} ${id(a.name)}(${value(length)}, ${value(
        fill
      )})`;
    }
    return `${!cs && language !== 'dart' && a.value[0] === 'file-size' ? 'long' : spelling(a.name)} ${id(a.name)} = ${value(a.value)}`;
  }
  function statement(key, a) {
    switch (key) {
      case 'declare':
        return declaration(a);
      case 'assign':
        return `${id(a.name)} = ${value(a.value)}`;
      case 'set-element':
        return `${id(a.name)}[${index(a.index)}] = ${value(a.value)}`;
      case 'evaluate':
        return value(a.expression);
      case 'break-loop':
        return 'break';
      case 'return-value':
        return `return ${value(a.value)}`;
      case 'print-line':
      case 'print':
        return typedPrint(language, cs, value(a.value), key === 'print-line');
      default:
        throw new Error(`unsupported statement ${key}`);
    }
  }
  const main = rows.findIndex(([depth, key]) => !depth && !functions.has(key));
  if (main < 0) {
    throw new Error('no main');
  }
  const render = (part) =>
    braceLines(part, value, heading, statement, prologue);
  const methods = render(rows.slice(0, main)),
    body = render(rows.slice(main));
  if (cpp) {
    // Declare later functions before the first call in a mutually recursive pair.
    methods.unshift(...cpp.prototypes.map((a) => `${signature(a)};`));
  }
  if (
    groovy &&
    body.some((line) => line.includes('CommonLibrary.processArguments('))
  ) {
    body.unshift('CommonLibrary.setProcessArguments(this, args)');
  }
  if (swift || groovy) {
    return scriptProgram(language, helpers, methods, body);
  }
  return wrapped({ language, kotlin, cpp, cs, helpers, methods, body });
}
function scriptProgram(language, helpers, methods, body) {
  const imports =
    language === 'swift@1' && helpers.has('ut_random_below')
      ? ['import Darwin']
      : [];
  return [...imports, ...helpers.values(), ...methods, ...body, '']
    .map((line) => line.replace(/;$/u, ''))
    .join('\n');
}
function dartProgram(helpers, methods, body) {
  const imports = [];
  if (helpers.has('header')) {
    imports.push(helpers.get('header'));
    helpers.delete('header');
  }
  const lines = [...methods, ...body];
  if (lines.some((line) => line.includes('stdout.write('))) {
    imports.push("import 'dart:io';");
  }
  // Keep the dart:math directive in the draw helper before any declaration.
  if (helpers.has('ut_random_below')) {
    imports.push(helpers.get('ut_random_below'));
    helpers.delete('ut_random_below');
  }
  const argv = lines.some((line) => line.includes('processArguments('));
  if (argv) {
    body.unshift('utSetProcessArguments(utNativeArgs);');
  }
  return [
    ...imports,
    ...helpers.values(),
    ...methods,
    argv ? 'void main(List<String> utNativeArgs) {' : 'void main() {',
    ...body.map((line) => `  ${line}`),
    '}',
    '',
  ].join('\n');
}
function wrapped({ language, kotlin, cpp, cs, helpers, methods, body }) {
  if (language === 'dart') {
    return dartProgram(helpers, methods, body);
  }
  if (language === 'd') {
    // A helper may have been recorded before the first use of the library.
    const imports = ['import std.stdio;', 'import std.conv;'];
    if (helpers.has('header')) {
      imports.push(helpers.get('header'));
      helpers.delete('header');
    }
    return [
      ...imports,
      ...helpers.values(),
      ...methods,
      'void main() {',
      ...body.map((line) => `  ${line}`),
      '}',
      '',
    ].join('\n');
  }
  if (kotlin) {
    return kotlinProgram(helpers, methods, body);
  }
  if (
    !cs &&
    body.some((line) => line.includes('CommonLibrary.processArguments('))
  ) {
    body.unshift('CommonLibrary.setProcessArguments(args);');
  }
  if (cpp) {
    const args = cpp.argumentsUsed;
    if (args) {
      body.unshift('ut_set_process_arguments(utNativeCount, utNativeArgs);');
    }
    return [
      '#include <iostream>',
      '#include <string>',
      '#include <vector>',
      ...helpers.values(),
      ...methods,
      args
        ? 'int main(int utNativeCount, char **utNativeArgs) {'
        : 'int main() {',
      ...body.map((line) => `  ${line}`),
      '  return 0;',
      '}',
      '',
    ].join('\n');
  }
  const header = cs
    ? 'using System;\npublic class Program {'
    : 'public final class Main {';
  const start = cs
    ? 'public static void Main() {'
    : 'public static void main(String[] args) {';
  const inside = [...methods, start, ...body.map((line) => `  ${line}`), '}'];
  return [
    header,
    ...helpers.values(),
    ...inside.map((line) => `  ${line}`),
    '}',
    '',
  ].join('\n');
}

// Python evaluates each range argument once. Retain that behavior for
// non-literal strides using a loop with private bounds. These typed recipes
// have no continue statements that could skip the final update.
export function expandSteps(rows, language) {
  const expandAll = language !== 'kotlin';
  const privateCounter = [
    'groovy',
    'nim',
    'vb',
    'pascal',
    'fortran',
    'machine',
  ].includes(language);
  const output = [];
  const pending = [];
  const close = (depth) => {
    while (pending.length && pending.at(-1)[0] > depth) {
      output.push(pending.pop());
    }
  };
  for (const [depth, key, a] of rows) {
    close(depth);
    // A reversed Swift half-open range traps even when its body should
    // never execute. Preserve Python's empty range and single evaluation.
    if (expandAll && key === 'for') {
      const end = a.end ?? a.last[1].left;
      if (
        ['pascal', 'fortran', 'machine'].includes(language) ||
        a.start[0] !== 'number' ||
        end[0] !== 'number' ||
        Number(a.start[1]) > Number(end[1])
      ) {
        const position = ['name', `pos${2 * output.length + 1}`];
        const bound = ['name', `pos${2 * output.length}`];
        const condition = ['less', { left: position, right: bound }];
        output.push(
          [depth, 'declare', { name: position, value: a.start }],
          [depth, 'declare', { name: bound, value: end }],
          [depth, 'while', { condition }],
          [depth + 1, 'declare', { name: a.variable, value: position }]
        );
        pending.push([
          depth + 1,
          'assign',
          {
            name: position,
            value: ['add', { left: position, right: ['number', '1'] }],
          },
        ]);
        continue;
      }
    }
    if (
      key !== 'for-stepped' ||
      (!expandAll && [a.start, a.end, a.step].every(([k]) => k === 'number'))
    ) {
      output.push([depth, key, a]);
      continue;
    }
    // Groovy rejects a later local with the same name as a loop variable
    // left in the outer scope. Bind the variable only inside the loop.
    const position = privateCounter
      ? ['name', `pos${2 * output.length + 2}`]
      : a.variable;
    const bound = ['name', `pos${2 * output.length}`];
    const step = ['name', `pos${2 * output.length + 1}`];
    const term = (op, left, right) => [op, { left, right }];
    const positive = term('greater', step, ['number', '0']);
    const negative = term('less', step, ['number', '0']);
    const condition = term(
      'or',
      term('and', positive, term('less', position, bound)),
      term('and', negative, term('greater', position, bound))
    );
    output.push(
      [depth, 'declare', { name: position, value: a.start }],
      [depth, 'declare', { name: bound, value: a.end }],
      [depth, 'declare', { name: step, value: a.step }],
      [depth, 'while', { condition }]
    );
    if (privateCounter) {
      output.push([
        depth + 1,
        'declare',
        { name: a.variable, value: position },
      ]);
    }
    pending.push([
      depth + 1,
      'assign',
      { name: position, value: term('add', position, step) },
    ]);
  }
  close(0);
  return output;
}

function kotlinRange(a, value) {
  const step = a.step ? value(a.step) : '1';
  if (
    a.last &&
    (a.last[0] !== 'subtract' ||
      a.last[1].right[0] !== 'number' ||
      a.last[1].right[1] !== '1')
  ) {
    throw new Error('Unexpected inclusive range');
  }
  if (step.startsWith('-')) {
    return `for (${id(a.variable)} in ${value(a.start)} downTo ${Number(a.end[1]) + 1} step ${step.slice(1)})`;
  }
  const stride = step === '1' ? '' : ` step ${step}`;
  return `for (${id(a.variable)} in ${value(a.start)} until ${value(a.end ?? a.last[1].left)}${stride})`;
}

function kotlinProgram(helpers, methods, body) {
  const args = body.some((line) => line.includes('utProcessArguments('));
  if (args) {
    body.unshift('utSetProcessArguments(utNativeArgs)');
  }
  return [
    ...helpers.values(),
    ...methods,
    args ? 'fun main(utNativeArgs: Array<String>) {' : 'fun main() {',
    ...body.map((line) => `  ${line}`),
    '}',
    '',
  ]
    .map((line) => line.replace(/;$/u, ''))
    .join('\n');
}

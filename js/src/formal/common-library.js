// The common library route from issue 1. Every language has a small library
// in `common-library/` with the same four output operations. This layer
// replaces print statements with calls to those operations. A translation
// that uses it is nearly line for line, because each language only has to
// spell a call. `recognizeCommonLibrary` does the reverse, so a program
// that calls the library can be translated to any language.
//
import {
  rustMaps,
  moduleImports,
  javascriptMaps,
  rustImports,
} from './rust-maps.js';
import { languageSyntax, namingConvention } from './languages.js';
import { nameWords, spellName } from './names.js';
import { node, rewrite, walk } from '../meta/tree.js';
import { partsToValue } from './rules.js';
import { constructedText } from './text-building.js';
import { collectionName, readCollectionName } from './collection-writer.js';
import { collectionOperations } from '../meta/collections.js';
import { ioOperations } from '../meta/io.js';
import { commonLibraryMember } from '../meta/ontology.js';
import {
  bashLibrary,
  matlabLibrary,
  hasLinkedIo,
  linkedIoName,
  isIoFunction,
  libraryArguments,
  recognizeIo,
} from './io.js';
import { splitVersion } from './versions.js';
import {
  combineOrigins,
  sourceOrigin,
  withOrigin,
} from '../translation/source-origins.js';

// The output operations supported by all common library implementations.
export const commonLibraryOperations = [
  'print-line',
  'write-text',
  'write-integer',
  'end-line',
];

export const rCommonLibraryPath = 'UT_R_COMMON_LIBRARY';

const es5Access = {
  imports: () => ["var utCommon = require('./common-library.cjs');"],
  prefix: 'utCommon.',
};

// How each language reaches the library: the lines that make it available
// and the prefix of each call.
export const commonLibraryAccess = {
  javascript: {
    imports: (names) => [
      `import { ${names.join(', ')} } from './common-library.mjs';`,
    ],
  },
  typescript: {
    imports: (names) => [
      `import { ${names.join(', ')} } from './common-library.ts';`,
    ],
  },
  python: {
    imports: (names) => [`from common_library import ${names.join(', ')}`],
  },
  ruby: { imports: () => ['require_relative "common_library"'] },
  lua: {
    imports: () => ['local common_library = require("common_library")'],
    prefix: 'common_library.',
  },
  php: { imports: () => ["require_once __DIR__ . '/common_library.php';"] },
  c: { imports: () => ['#include "common_library.h"'] },
  cpp: { imports: () => ['#include "common_library.hpp"'] },
  csharp: { prefix: 'CommonLibrary.' },
  java: { prefix: 'CommonLibrary.' },
  go: {},
  rust: {
    imports: (names) => [
      'mod common_library;',
      `use common_library::{${names.includes('object_map_create') ? 'UtObject, ' : ''}${names.join(', ')}};`,
    ],
  },
  kotlin: {},
  swift: {},
  perl: {
    imports: (names) =>
      names.some(isIoFunction)
        ? ['require "common_library.pl";']
        : ['require "./common_library.pl";'],
  },
  dart: { imports: () => ["import 'common_library.dart';"] },
  scala: { prefix: 'CommonLibrary.' },
  julia: { imports: () => ['include("common_library.jl")'] },
  r: {
    imports: (names) => [
      names.some(isIoFunction)
        ? `source(Sys.getenv("${rCommonLibraryPath}", "common_library.R"))`
        : 'source("common_library.R")',
    ],
  },
  groovy: { prefix: 'CommonLibrary.' },
  objc: { imports: () => ['#import "CommonLibrary.h"'] },
  nim: { imports: () => ['import common_library'] },
  d: { imports: () => ['import common_library;'] },
  pascal: { imports: () => ['uses CommonLibrary;'] },
  fortran: { imports: () => ['use common_library'] },
  ada: { imports: () => ['Common_Library'] },
  vb: { prefix: 'CommonLibrary.' },
  bash: { imports: () => [bashLibrary] },
  matlab: { imports: () => [matlabLibrary] },
  zig: {
    imports: () => ['const common_library = @import("common_library.zig");'],
    prefix: 'common_library.',
  },
  lean: { imports: () => ['import CommonLibrary'], prefix: 'CommonLibrary.' },
  rocq: { imports: () => ['Load common_library.'], prefix: 'CommonLibrary.' },
  // Scripts of a GameMaker project share one global scope.
  gml: {},
};

const call = (operation, argument) =>
  node('Evaluate', {
    expression: node('Call', {
      callee: operation,
      arguments: argument ? [argument] : [],
      library: 'common',
      type: 'nothing',
    }),
  });

// One print statement becomes one or more library calls.
function libraryCalls({ value, newline }) {
  const parts = value.kind === 'Interpolation' ? value.parts : [value];
  if (newline && parts.length === 1 && parts[0].type === 'text') {
    return [call('print-line', parts[0])];
  }
  const calls = parts.map((part) => {
    if (part.type === 'text') {
      return call('write-text', part);
    }
    if (part.type === 'integer') {
      return call('write-integer', part);
    }
    if (part.type === 'real') {
      // Use the target's text conversion before passing the result to the library.
      return call('write-text', { ...constructedText([part]), type: 'text' });
    }
    throw new Error(
      `The common library cannot write a ${part.type ?? 'untyped'} value`
    );
  });
  return newline ? [...calls, call('end-line')] : calls;
}

// Meta layer: replace every print statement with common library calls.
export function useCommonLibrary(program) {
  const replaced = rewrite(program, (current) =>
    current.kind === 'Block'
      ? {
          ...current,
          statements: current.statements.flatMap((statement) =>
            statement.kind === 'Print' ? libraryCalls(statement) : [statement]
          ),
        }
      : current
  );
  return { ...replaced, libraries: ['common'] };
}

// The lines that make the library available are not part of the program.
const isLibraryImport = (text) => /common[-_]?library/i.test(text);

// Some languages load the library with a call: Lua's
// `local common_library = require(...)`, Julia's `include(...)` and R's
// `source(...)`.
const loaders = new Set(['require', 'include', 'source']);
const isLibraryLoad = (statement) => {
  const call = statement.value ?? statement.expression;
  return (
    call?.kind === 'Call' &&
    loaders.has(call.callee) &&
    isLibraryImport(call.arguments[0]?.value ?? '')
  );
};

// Consecutive prints that came from library calls are one print statement:
// the writes up to and including the one that ends the line are joined.
function mergeLibraryPrints(statements) {
  const merged = [];
  let pending = [];
  const flush = (newline) => {
    if (pending.length > 0 || newline) {
      const print = node('Print', {
        value: partsToValue(
          pending.flatMap(({ value }) =>
            value.kind === 'Interpolation' ? value.parts : [value]
          )
        ),
        newline,
        fromLibrary: true,
      });
      merged.push(withOrigin(print, combineOrigins(pending.map(sourceOrigin))));
    }
    pending = [];
  };
  for (const statement of statements) {
    if (statement.kind !== 'Print' || !statement.fromLibrary) {
      flush(false);
      merged.push(statement);
    } else if (statement.newline) {
      pending.push(statement);
      flush(true);
    } else {
      pending.push(statement);
    }
  }
  flush(false);
  return merged;
}

function loadsLibrary(call, callee, ...paths) {
  return (
    call?.kind === 'Call' &&
    call.callee === callee &&
    call.arguments.length === paths.length &&
    paths.every(
      (path, index) =>
        call.arguments[index].kind === 'Text' &&
        call.arguments[index].value === path
    )
  );
}

function loadsRLibrary({ kind, expression }) {
  return (
    kind === 'Evaluate' &&
    (loadsLibrary(expression, 'source', 'common_library.R') ||
      (expression?.kind === 'Call' &&
        expression.callee === 'source' &&
        expression.arguments.length === 1 &&
        loadsLibrary(
          expression.arguments[0],
          'Sys.getenv',
          rCommonLibraryPath,
          'common_library.R'
        )))
  );
}

// A hoisted declaration does not initialize its value. Only a leading,
// unshadowed require binds the receiver for every call in the program.
function loadsCommonJs(program) {
  const first = program.main.statements.find(
    ({ kind }) => kind !== 'Comment' && kind !== 'Blank'
  );
  if (
    first?.kind !== 'Declaration' ||
    first.name !== 'utCommon' ||
    !loadsLibrary(first.value, 'require', './common-library.cjs')
  ) {
    return false;
  }
  const bound = (name) => name === 'utCommon' || name === 'require';
  let occurrences = 0;
  walk(program, (item) => {
    if (
      bound(item.name) ||
      bound(item.variable) ||
      item.parameters?.some(({ name }) => bound(name))
    ) {
      occurrences++;
    }
  });
  return occurrences === 1;
}

function loadsIoLibrary(program, id, ownFunctions) {
  const statements = program.main.statements;
  if (id === 'javascript') {
    return loadsCommonJs(program);
  }
  if (id === 'lua') {
    return statements.some(
      ({ kind, name, value }) =>
        kind === 'Declaration' &&
        name === 'common_library' &&
        loadsLibrary(value, 'require', 'common_library')
    );
  }
  if (id === 'julia' && !ownFunctions.has('include')) {
    return statements.some(
      ({ kind, expression }) =>
        kind === 'Evaluate' &&
        loadsLibrary(expression, 'include', 'common_library.jl')
    );
  }
  return false;
}

function mapReader(id, program) {
  if (id === 'rust') {
    return rustMaps(program);
  }
  return ['javascript', 'typescript'].includes(id)
    ? javascriptMaps(program)
    : undefined;
}

// Read library calls as neutral collection operations and print statements.
export function recognizeCommonLibrary(program, { from } = {}) {
  const ownFunctions = new Set(program.functions.map((item) => item.name));
  const { id } = splitVersion(from ?? '');
  const loadsR = (statement) =>
    id === 'r' &&
    !ownFunctions.has('source') &&
    !ownFunctions.has('Sys.getenv') &&
    loadsRLibrary(statement);
  const callLoadedLibrary =
    loadsIoLibrary(program, id, ownFunctions) ||
    (id === 'r' && program.main.statements.some(loadsR));
  const imported =
    callLoadedLibrary ||
    program.imports.some(isLibraryImport) ||
    (id !== 'javascript' && program.main.statements.some(isLibraryLoad));
  const mayRead = (call) =>
    call?.kind === 'Call' && !ownFunctions.has(call.callee);
  const nativeMap = mapReader(id, program);
  const readCollection = (current) =>
    nativeMap?.(current) || recognizeCollection(current, mayRead, id, imported);
  const recognized = rewrite(program, (current) => {
    if (
      id === 'ada' &&
      current.kind === 'Name' &&
      ['common_library.read_line', 'common_library.read_character'].includes(
        current.name.toLowerCase()
      ) &&
      program.imports.includes('with common_library')
    ) {
      return node(
        current.name.toLowerCase().endsWith('read_line')
          ? 'ReadLine'
          : 'ReadCharacter',
        { arguments: [], sourceMember: current.name }
      );
    }
    const collection = readCollection(current);
    const io =
      (imported || id === 'csharp' || hasLinkedIo(id)) &&
      mayRead(current) &&
      recognizeIo(
        current,
        program,
        from,
        operationOf(current),
        callLoadedLibrary
      );
    return io || collection || recognizeOutput(current, mayRead, id);
  });
  const leanArguments =
    from === 'lean' && program.imports.includes('import CommonLibrary');
  const merged = rewrite(recognized, (current) =>
    current.kind === 'Block'
      ? { ...current, statements: mergeLibraryPrints(current.statements) }
      : current
  );
  return {
    ...merged,
    main: {
      ...merged.main,
      statements: merged.main.statements.filter(
        (statement, index) =>
          !(id === 'javascript'
            ? callLoadedLibrary && statement.name === 'utCommon'
            : isLibraryLoad(statement)) &&
          !loadsR(statement) &&
          !(
            leanArguments &&
            index === 0 &&
            statement.expression?.callee === 'CommonLibrary.setProcessArguments'
          )
      ),
    },
    imports: merged.imports.filter((text) => !isLibraryImport(text)),
  };
}

const operationOf = ({ callee }) =>
  nameWords(callee.split(/\.|::/u).at(-1)).join('-');

function recognizeCollection(current, mayRead, id, imported) {
  if (
    id === 'ada' &&
    imported &&
    current.kind === 'Name' &&
    /^(map|stack|queue)_create$/iu.test(current.name)
  ) {
    current = node('Call', { callee: current.name, arguments: [] });
  }
  if (
    current.kind === 'Declaration' &&
    current.value?.kind === 'CollectionCall' &&
    current.value.operation.endsWith('-create')
  ) {
    return {
      ...current,
      type: collectionOperations.get(current.value.operation).result,
    };
  }
  if (!mayRead(current)) {
    return undefined;
  }
  const operation = readCollectionName(
    id,
    current.callee,
    operationOf(current),
    imported
  );
  if (
    collectionOperations.get(operation)?.arity === current.arguments.length &&
    commonLibraryMember(operation)
  ) {
    return node('CollectionCall', {
      operation,
      arguments: current.arguments,
      sourceMember: current.callee,
    });
  }
  return undefined;
}

function recognizeOutput(current, mayRead, id) {
  const expression = current.expression;
  if (current.kind !== 'Evaluate' || !mayRead(expression)) {
    return current;
  }
  const [argument] = expression.arguments;
  switch (operationOf(expression)) {
    case 'print-line':
      return libraryPrint(argument, true);
    case 'write-text':
      // joinJavaText forces string concatenation with an empty first operand.
      if (
        id === 'java' &&
        argument?.kind === 'Binary' &&
        ['add', 'concatenate'].includes(argument.operator) &&
        argument.left.kind === 'Text' &&
        argument.left.value === ''
      ) {
        return libraryPrint(argument.right, false);
      }
      return libraryPrint(argument, false);
    case 'write-integer':
      return libraryPrint(argument, false);
    case 'end-line':
      return libraryPrint(node('Text', { value: '' }), true);
    default:
      return current;
  }
}

const libraryPrint = (value, newline) =>
  node('Print', { value, newline, fromLibrary: true });

const usesArgumentLibrary = (current, to) =>
  current.kind === 'ProcessArguments' &&
  (libraryArguments(to, current.includeProgram) ||
    (to === 'objc' && current.callee === 'process_arguments'));

function libraryOperation(current, to, useCommon) {
  // Rattle embeds its own file and collection helpers. Path operations,
  // append and system handles use the linked Rust module.
  if (to === 'rattle') {
    const operation = ioOperations.get(current.kind);
    return operation?.filesystem ||
      current.kind === 'AppendFile' ||
      /^(Thread|Tcp)/u.test(current.kind)
      ? operation?.name
      : undefined;
  }
  if (usesArgumentLibrary(current, to)) {
    return 'process-arguments';
  }
  if (current.kind === 'CollectionCall') {
    return current.operation;
  }
  if (useCommon && current.kind === 'Call' && current.library === 'common') {
    return current.callee;
  }
  return to === 'rocq' ? undefined : ioOperations.get(current.kind)?.name;
}

const targetAccess = (to) => commonLibraryAccess[to === 'rattle' ? 'rust' : to];

const standardExit = (item) =>
  item.kind === 'Call' && item.callee === 'exit' && item.library === 'standard';

function targetModules(imports, from, to) {
  if (from === 'rust' && ['javascript', 'typescript'].includes(to)) {
    return moduleImports(imports);
  }
  return to === 'rust' && ['javascript', 'typescript'].includes(from)
    ? rustImports(imports)
    : [];
}

// Context rule: spell each library call for the target language and list
// the lines that make the library available.
export function spellCommonLibrary(program, { to, target, from }) {
  const modules = targetModules(program.imports, from, to);
  const access = target === 'javascript@es5' ? es5Access : targetAccess(to);
  if (!access) {
    return program;
  }
  const convention = namingConvention(languageSyntax(to), 'function');
  const exitImport = {
    dart: "import 'dart:io';",
    swift: 'import Foundation',
    d: 'import core.stdc.stdlib : exit;',
  }[to];
  const used = new Set();
  const useCommon = program.libraries?.includes('common');
  const initialized = new Set();
  if (to === 'rust') {
    walk(program, (current) => {
      if (
        current.kind === 'CollectionCall' &&
        collectionOperations.get(current.operation)?.stores !== undefined &&
        current.arguments[0]?.kind === 'Name'
      ) {
        initialized.add(current.arguments[0].name);
      }
    });
  }
  // Native maps use the assignment flag on this declaration. A map
  // with the same name in another function is a separate binding.
  const empty = (item) =>
    item.value.native ? !item.elementsAssigned : !initialized.has(item.name);
  const spelled = rewrite(program, (current) => {
    if (
      to === 'rust' &&
      current.kind === 'Declaration' &&
      current.value?.kind === 'CollectionCall' &&
      current.value.operation.endsWith('-create') &&
      empty(current)
    ) {
      return { ...current, emptyCollection: true };
    }
    if (
      current.kind === 'CollectionCall' &&
      current.native &&
      ['javascript', 'typescript', 'rust'].includes(to)
    ) {
      return current;
    }
    if (exitImport && standardExit(current) && !modules.includes(exitImport)) {
      modules.push(exitImport);
    }
    const operation = libraryOperation(current, to, useCommon);
    if (!operation) {
      return current;
    }
    const spelling = spellName(
      current.kind === 'CollectionCall'
        ? collectionName(to, current)
        : operation,
      convention
    );
    used.add(spelling);
    return {
      ...current,
      callee: libraryCallee(current.kind, to, access, spelling),
    };
  });
  if (!used.size && !useCommon && !modules.length) {
    return to === 'rust' ? spelled : program;
  }
  const library =
    used.size || useCommon ? (access.imports?.([...used]) ?? []) : [];
  if (systemHeader(to, used)) {
    library.push('#include "common_library_system.h"');
  }
  return { ...spelled, libraryImports: [...modules, ...library] };
}

function systemHeader(to, used) {
  return (
    ['c', 'objc', 'cpp'].includes(to) &&
    [...used].some((name) => /^(?:tcp|thread)(?:_|[A-Z])/u.test(name))
  );
}

function libraryCallee(kind, target, access, spelling) {
  if (target === 'objc' && kind === 'ProcessArguments') {
    return 'process_arguments';
  }
  return linkedIoName(kind, target) ?? (access.prefix ?? '') + spelling;
}

// The common library route from issue 1. Every language has a small library
// in `common-library/` with the same four output operations. This layer
// replaces print statements with calls to those operations. A translation
// that uses it is nearly line for line, because each language only has to
// spell a call. `recognizeCommonLibrary` does the reverse, so a program
// that calls the library can be translated to any language.
//
import { languageSyntax, namingConvention } from './languages.js';
import { nameWords, spellName } from './names.js';
import { node, rewrite, walk } from '../meta/tree.js';
import { partsToValue } from './rules.js';
import { collectionOperations } from '../meta/collections.js';
import { ioOperations } from '../meta/io.js';
import { commonLibraryMember } from '../meta/ontology.js';
import {
  csharpFileBytesPrefix,
  bashLibrary,
  matlabLibrary,
  csharpInputPrefix,
  hasLinkedIo,
  linkedIoName,
  pathFunctions,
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
      `use common_library::{${names.join(', ')}};`,
    ],
  },
  kotlin: {},
  swift: {},
  perl: {
    imports: (names) =>
      names.some((name) =>
        [
          'process_arguments',
          'read_character',
          'read_line',
          'read_file',
          'read_file_lines',
          'write_file',
          'append_file',
          ...pathFunctions,
          'read_file_bytes',
          'write_file_bytes',
        ].includes(name)
      )
        ? ['require "common_library.pl";']
        : ['require "./common_library.pl";'],
  },
  dart: { imports: () => ["import 'common_library.dart';"] },
  scala: { prefix: 'CommonLibrary.' },
  julia: { imports: () => ['include("common_library.jl")'] },
  r: {
    imports: (names) => [
      names.some((name) =>
        ['read_line', 'read_file_bytes', 'write_file_bytes'].includes(name)
      )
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
        value: partsToValue(pending.map(({ value }) => value)),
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
  const recognized = rewrite(program, (current) => {
    if (
      id === 'ada' &&
      current.kind === 'Name' &&
      current.name.toLowerCase() === 'common_library.read_line' &&
      program.imports.includes('with common_library')
    ) {
      return node('ReadLine', { arguments: [], sourceMember: current.name });
    }
    const collection = imported && recognizeCollection(current, mayRead);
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
    return io || collection || recognizeOutput(current, mayRead);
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

function recognizeCollection(current, mayRead) {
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
  const operation = operationOf(current);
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

function recognizeOutput(current, mayRead) {
  const expression = current.expression;
  if (current.kind !== 'Evaluate' || !mayRead(expression)) {
    return current;
  }
  const [argument] = expression.arguments;
  switch (operationOf(expression)) {
    case 'print-line':
      return libraryPrint(argument, true);
    case 'write-text':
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

function libraryOperation(current, to, useCommon) {
  if (
    current.kind === 'ProcessArguments' &&
    libraryArguments(to, current.includeProgram)
  ) {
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

// Context rule: spell each library call for the target language and list
// the lines that make the library available.
export function spellCommonLibrary(program, { to, target }) {
  const access =
    target === 'javascript@es5' ? es5Access : commonLibraryAccess[to];
  if (!access) {
    return program;
  }
  const convention = namingConvention(languageSyntax(to), 'function');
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
  const spelled = rewrite(program, (current) => {
    if (
      to === 'rust' &&
      current.kind === 'Declaration' &&
      current.value?.kind === 'CollectionCall' &&
      current.value.operation.endsWith('-create') &&
      !initialized.has(current.name)
    ) {
      return { ...current, emptyCollection: true };
    }
    const operation = libraryOperation(current, to, useCommon);
    if (!operation) {
      return current;
    }
    const spelling = spellName(operation, convention);
    used.add(spelling);
    return {
      ...current,
      callee: libraryCallee(current.kind, to, access, spelling),
    };
  });
  return used.size
    ? { ...spelled, libraryImports: access.imports?.([...used]) ?? [] }
    : useCommon
      ? { ...program, libraryImports: access.imports?.([]) ?? [] }
      : program;
}

function libraryCallee(kind, target, access, spelling) {
  if (kind === 'ReadLine' && target === 'php') {
    return 'utReadLine';
  }
  if (target === 'csharp') {
    if (kind === 'ReadLine') {
      return csharpInputPrefix + spelling;
    }
    if (kind === 'ReadFileBytes' || kind === 'WriteFileBytes') {
      return csharpFileBytesPrefix + spelling;
    }
  }
  return linkedIoName(kind, target) ?? (access.prefix ?? '') + spelling;
}

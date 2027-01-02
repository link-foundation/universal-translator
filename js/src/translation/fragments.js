import { standaloneMacros } from '../formal/rattle-macros.js';
import { retainLayout } from '../meta/source-layout.js';
// Fragments: a whole program, one or more function definitions, or one or
// more statements, read and written on their own.
//
// A fragment must be complete: a function ends with its closing, a block
// statement with its end, and a single line statement is a whole statement.
//
// Reading needs no grammar of its own. The source language writes its own
// program shape around a marker (a main block holding a marker comment, or
// a final function announced by a marker comment), the fragment replaces
// the marker, and the whole text is parsed like any program. Writing works
// the same way backwards: the target writes a program whose statements or
// functions lie between two marker comments, and the text between the
// markers is the fragment.

import { lookupDialect } from '../questions/lookup.js';
import {
  block,
  laterCalls,
  node,
  number,
  rewrite,
  sameMeaning,
  walk,
} from '../meta/tree.js';
import { agdaFragment } from '../meta/agda-equations.js';
import { readAgdaFragment } from '../meta/agda-reader.js';
import { inferTypes } from '../meta/types.js';
import { readSteps } from '../formal/dialects/sql-steps.js';
import { avoidReserved, renameDeclared, neutralName } from '../formal/names.js';
import {
  scalarWriter,
  readSqlScalar,
  writeSqlScalar,
} from '../formal/dialects/sql.js';
import { readFrame } from '../formal/dialects/sql-frame.js';
import { tokenize } from '../formal/lexer.js';
import { parserFor } from '../formal/parser.js';
import { emitProgram, emitterFor } from '../formal/emitter.js';
import { declaredVariables } from '../formal/dialects/shared.js';
import { languageSyntax } from '../formal/languages.js';
import { textBuildingSource } from '../formal/text-building.js';
import { runtimeOperationSource } from '../formal/runtime-operations.js';
import { machineTargetIds } from '../formal/machine.js';
import { isNaturalLanguage } from '../natural/catalog.js';
import { usedNames } from '../meta/for-each.js';
import { inheritOrigin, remapOrigins, withOrigin } from './source-origins.js';

export const fragmentKinds = [
  'program',
  'functions',
  'definitions',
  'statements',
];

const marker = 'universal-translator-fragment';
const startMarker = `${marker}-start`;
const endMarker = `${marker}-end`;

const comment = (text) => node('Comment', { text });

const program = ({ functions = [], statements = [], comments = [] } = {}) =>
  node('Program', {
    comments,
    imports: [],
    functions,
    main: block(statements),
  });

// Try a scalar only after the complete SQL grammar. Malformed statements
// and trailing clauses must never be accepted as column names.
function sqlFragment(source) {
  const syntax = languageSyntax('sql');
  const Parser = parserFor(syntax);
  function read(text, receiver) {
    const tokens = tokenize(text, syntax);
    if (
      tokens.some(
        (token) =>
          token.type === 'name' &&
          !token.quote &&
          /^(select|from|where|as|insert|delete|update|drop|create|with|order|group|by|limit)$/iu.test(
            token.value
          )
      )
    ) {
      return undefined;
    }
    return readSqlScalar(new Parser(tokens, syntax), receiver);
  }
  try {
    if (source.trimStart().startsWith('CREATE TEMP TABLE "ut_run"')) {
      const Emitter = emitterFor('sql');
      const item = readSteps(
        source.trim(),
        read,
        scalarWriter(new Emitter(syntax), 'sql')
      );
      if (!item) {
        return;
      }
      const fn = item.kind === 'Function';
      const scope = program(
        fn ? { functions: [item] } : { statements: [item] }
      );
      const meta = inferTypes(renameDeclared(scope, neutralName));
      return {
        kind: fn ? 'functions' : 'statements',
        program: retainLayout(meta, source, 'sql'),
      };
    }
    const statement = readFrame(source, read);
    if (statement) {
      const meta = inferTypes(program({ statements: [statement] }));
      return { kind: 'statements', program: retainLayout(meta, source, 'sql') };
    }
  } catch {
    // Keep the diagnostic from the full grammar.
  }
  return undefined;
}

// A statement lifted from a function has no header naming its output.
// Leave the binding in a native comment and use a real function scope on
// readback. Plain assignments followed by a bare return keep their meaning.
function resultBinding(meta, to) {
  if (!['fortran', 'matlab'].includes(to)) {
    return undefined;
  }
  let valued = false;
  walk(meta.main, (item) => {
    valued ||= item.kind === 'Return' && Boolean(item.value);
  });
  if (!valued) {
    return undefined;
  }
  const names = new Set(
    [...usedNames(meta.main)].map((name) =>
      name.toLowerCase().replaceAll(/[-_]/gu, '')
    )
  );
  let suffix = '';
  for (let i = 2; names.has(`utfragmentresult${suffix}`); i++) {
    suffix = String(i);
  }
  return `ut_fragment_result${suffix}`;
}

function readResultBody(source, from, toMeta) {
  const fortran = from === 'fortran';
  const [header, ...body] = sourceLines(source);
  const match = /^([!%]) result\((ut_fragment_result[0-9]*)\)$/u.exec(
    header.trim()
  );
  if (!match || match[1] !== (fortran ? '!' : '%')) {
    return undefined;
  }
  const name = match[2];
  // The parser masks verified runtime procedures. Remove their Fortran
  // separator as well, keeping all the original line numbers.
  if (fortran && body.includes('contains')) {
    const { definitions } = runtimeOperationSource(
      source,
      languageSyntax(from)
    );
    const first = definitions[0]?.[0];
    if (first !== undefined) {
      const before = source.slice(0, first).split('\n').length - 3;
      if (body[before] === 'contains') {
        body[before] = '';
      }
    }
  }
  const prefix = fortran
    ? [
        'program main',
        'implicit none',
        'contains',
        `recursive integer(8) function fragment_body() result(${name})`,
      ]
    : [`function ${name} = fragment_body()`];
  const suffix = fortran
    ? ['end function fragment_body', 'end program main']
    : ['end'];
  const parsed = toMeta([...prefix, ...body, ...suffix, ''].join('\n'), from);
  if (parsed.functions.length !== 1 || parsed.main.statements.length) {
    throw new Error('Expected a single function body');
  }
  const meta = program({ statements: parsed.functions[0].body.statements });
  const origins = [
    ...prefix.map(() => undefined),
    ...ownOrigins(source).slice(1),
  ];
  return {
    kind: 'statements',
    program: retainLayout(remapOrigins(meta, source, origins), source, from),
  };
}

// A function that closes the wrapper: the fragment's functions stand before
// it, and the marker comment above it shows where they go.
const closingFunction = (comments) =>
  inferTypes(
    program({
      functions: [
        node('Function', {
          name: 'fragmentEnd',
          parameters: [],
          returnType: 'integer',
          body: block([node('Return', { value: number(0) })]),
          comments,
        }),
      ],
    })
  ).functions[0];

function fragmentInput(kind, meta, to) {
  if (to === 'sql' && kind === 'functions') {
    return { ...meta, statementFragment: true };
  }
  if (kind !== 'statements') {
    return meta;
  }
  if (to === 'sql' && meta.main.statements.length === 1) {
    return { ...meta, statementFragment: true };
  }
  return bindArray(meta, to);
}

function needsArrayBinding(to) {
  if (
    isNaturalLanguage(to) ||
    machineTargetIds.includes(to) ||
    lookupDialect(to)
  ) {
    return false;
  }
  const { id, arrayFill } = languageSyntax(to);
  return id !== 'go' && (arrayFill || ['cpp', 'ada', 'zig'].includes(id));
}

// A standalone array has no destination for a target's allocation and
// fill loop. Give that operation a fresh binding, keeping the existing
// declaration lowering responsible for the target's bounds and indexing.
function bindArray(meta, to) {
  const [item] = meta.main.statements;
  const value = item?.expression;
  if (
    meta.main.statements.length !== 1 ||
    item?.kind !== 'Evaluate' ||
    value?.kind !== 'NewArray' ||
    value.fill?.kind !== 'Number' ||
    !needsArrayBinding(to)
  ) {
    return meta;
  }
  // Some loop bounds repeat the length. Only duplicate pure arithmetic.
  let pure = true;
  walk(value.length, (part) => {
    pure &&= ['Binary', 'Unary', 'Number', 'Name'].includes(part.kind);
  });
  if (!pure) {
    return meta;
  }
  const used = new Set(
    [...usedNames(value)].map((name) =>
      name.toLowerCase().replaceAll(/[-_]/gu, '')
    )
  );
  let name = 'values';
  for (let i = 1; used.has(name); i++) {
    name = i === 1 ? 'items' : `items${i}`;
  }
  const binding = node('Declaration', {
    name,
    value,
    type: value.type,
    mutable: false,
  });
  return { ...meta, main: block([inheritOrigin(binding, item)]) };
}

// The selected statement can return from its original function. Give it
// a local boundary in Elixir, where a bare value would lose the return
// on readback and would not exit an enclosing branch or reduction.
function elixirReturnScope(meta) {
  let returns = false;
  walk(meta.main, (item) => {
    returns ||= item.kind === 'Return';
  });
  if (!returns) {
    return undefined;
  }
  const body = block(
    meta.main.statements.map((s) =>
      s.kind === 'Return' ? { ...s, taggedReturn: true } : s
    )
  );
  const scope = {
    ...closingFunction([]),
    name: 'fragment_body',
    body,
    returnScope: true,
  };
  return { ...meta, functions: [scope], main: block() };
}

const leadingSpace = (line) => /^\s*/.exec(line)[0];

// Lines without their common indentation and without blank lines around.
function dedent(lines) {
  const trimmed = [...lines];
  while (trimmed.length && !trimmed[0].trim()) {
    trimmed.shift();
  }
  while (trimmed.length && !trimmed.at(-1).trim()) {
    trimmed.pop();
  }
  const written = trimmed.filter((line) => line.trim());
  const common = Math.min(...written.map((line) => leadingSpace(line).length));
  return trimmed.map((line) => (line.trim() ? line.slice(common) : ''));
}

const sourceLines = (source) =>
  source.replaceAll('\r\n', '\n').replace(/\n+$/, '').split('\n');

const markerLine = (lines, text) =>
  lines.findIndex((line) => line.includes(text));

// A variable that the declarations wrapper declares, to find where the
// language writes its declarations.
const markerVariable = 'fragmentVariable';

// The source language's program around a marker, and where the fragment
// goes: statements replace the marker line, functions stand above it. The
// declarations wrapper also declares a variable; where the language writes
// declarations apart from the statements (Pascal, Fortran, Ada), the
// fragment's declarations go below that declaration.
const wrappers = new Map();
function wrapper(from, kind) {
  const key = `${from} ${kind}`;
  if (!wrappers.has(key)) {
    const shapes = {
      statements: () => program({ statements: [comment(marker)] }),
      declarations: () =>
        inferTypes(
          program({
            statements: [
              node('Declaration', {
                name: markerVariable,
                value: number(0),
                mutable: true,
              }),
              comment(marker),
            ],
          })
        ),
      functions: () => program({ functions: [closingFunction([marker])] }),
    };
    const lines = sourceLines(emitProgram(shapes[kind](), from));
    const at = markerLine(lines, marker);
    const declared = lines
      .slice(0, at)
      .flatMap((line, index) => (line.includes(markerVariable) ? [index] : []));
    wrappers.set(key, {
      lines,
      at,
      // The line that declares the variable apart from its first value.
      declaration: declared.length > 1 ? declared[0] : -1,
    });
  }
  return wrappers.get(key);
}

const indented = (lines, indent) =>
  lines.map((line) =>
    line.text ? { ...line, text: `${indent}${line.text}` } : line
  );

// The wrapped fragment and, for each of its lines, the fragment line it
// comes from. Undefined when the kind does not apply to the language or the
// fragment.
function wrap(source, from, kind) {
  const { lines, at, declaration } = wrapper(from, kind);
  const all = sourceLines(source);
  const leading = all.findIndex((line) => line.trim());
  const fragment = (source.trim() ? dedent(all) : []).map((text, index) => ({
    text,
    origin: leading + index + 1,
  }));
  const own = (part) => part.map((text) => ({ text }));
  const indent = (index) => leadingSpace(lines[index]);
  let parts;
  if (kind === 'declarations') {
    // The declarations end at the first blank line of the fragment.
    const blank = fragment.length
      ? fragment.findIndex((line) => !line.text)
      : 0;
    if (declaration < 0 || blank < 0) {
      return undefined;
    }
    const body = fragment.findIndex(
      (line, index) => index > blank && line.text
    );
    parts = [
      ...own(lines.slice(0, declaration + 1)),
      ...indented(fragment.slice(0, blank), indent(declaration)),
      ...own(lines.slice(declaration + 1, at)),
      ...indented(body < 0 ? [] : fragment.slice(body), indent(at)),
      ...own(lines.slice(at + 1)),
    ];
  } else {
    parts = [
      ...own(lines.slice(0, at)),
      ...indented(fragment, indent(at)),
      ...own(lines.slice(kind === 'statements' ? at + 1 : at)),
    ];
  }
  return {
    text: `${parts.map((line) => line.text).join('\n')}\n`,
    origins: parts.map((line) => line.origin),
  };
}

// The fragment line of each line of the fragment read as it is.
const ownOrigins = (source) =>
  sourceLines(source).map((line, index) => index + 1);

// A syntax error reported at its line in the fragment. An error past the
// last line of the fragment lies in the closing of the wrapper: the
// fragment ended before something it opened was closed.
function fragmentLine(error, origins, count) {
  const match = /^(.*) \(line (\d+)\)$/s.exec(error.message);
  if (!match) {
    return { message: error.message, line: 0 };
  }
  const at = Number(match[2]) - 1;
  const last = origins.findLastIndex((origin) => origin !== undefined);
  if (at > last) {
    return {
      message: `it ends before its closing (line ${count})`,
      line: count + 1,
    };
  }
  const line =
    origins.slice(0, at + 1).findLast((origin) => origin !== undefined) ?? 1;
  return { message: `${match[1]} (line ${line})`, line };
}

// An identifier as a whole word, or with the underscore that Fortran adds
// to a name it reserves.
const holdsName = (line, identifier) =>
  new RegExp(`(^|[^A-Za-z0-9_$])${identifier}_?([^A-Za-z0-9_$]|$)`).test(line);

// Languages that declare every variable before the first statement (Pascal,
// Fortran, Ada) write the declarations of a statements fragment above it:
// the lines that the statements add to the empty program and that name a
// declared variable, with a one word heading above them (Pascal's var).
function declarationLines(lines, emptyLines, declared) {
  const empty = new Set(emptyLines);
  const added = (line) => line.trim() && !empty.has(line);
  const chosen = lines.map(
    (line) =>
      added(line) && declared.some((identifier) => holdsName(line, identifier))
  );
  return lines.filter(
    (line, index) =>
      chosen[index] ||
      (added(line) && /^\s*[A-Za-z0-9_]+$/.test(line) && chosen[index + 1])
  );
}

const notComplete = (message) =>
  new Error(`The fragment is not complete: ${message}`);

const nativeUnit = (meta) =>
  Boolean(meta.rattle) ||
  meta.kind === 'CDefinitions' ||
  ['CTranslationUnit', 'ReferenceFragment'].includes(
    meta.main.statements[0]?.kind
  );
// What a whole program read from the source holds.
function programKind(meta) {
  if (nativeUnit(meta)) {
    return 'program';
  }
  const hasFunctions = meta.functions.length > 0;
  const hasDefinitions = meta.definitions?.length > 0;
  const hasDeclarations = hasFunctions || hasDefinitions;
  const hasStatements = meta.main.statements.some(
    (statement) => statement.kind !== 'Comment'
  );
  // A main function or procedure makes the source a program even when it
  // is empty.
  if (
    meta.mainComments !== undefined ||
    (meta.imports?.length && !hasStatements && !hasDeclarations) ||
    (hasDeclarations && hasStatements)
  ) {
    return 'program';
  }
  if (hasDefinitions) {
    return 'definitions';
  }
  if (hasFunctions) {
    return 'functions';
  }
  // Standalone comments are translatable even without executable code.
  return meta.main.statements.length || meta.comments.length
    ? 'statements'
    : undefined;
}

// The fragment of a wrapped program, or a reason why the wrapper changed
// shape (the fragment closed a block it did not open).
function unwrap(meta, empty, kind) {
  if (meta.definitions?.length) {
    return { problem: 'it holds type definitions outside a complete program' };
  }
  if (kind !== 'functions') {
    if (
      meta.functions.length !== empty.functions.length ||
      !sameMeaning(meta.functions, empty.functions)
    ) {
      return { problem: 'it closes the block around it' };
    }
    const statements = [
      ...meta.comments.map(comment),
      ...meta.main.statements.slice(empty.main.statements.length),
    ];
    return statements.length
      ? { fragment: program({ statements }) }
      : { problem: 'it holds no statement' };
  }
  const closing = meta.functions.at(-1);
  if (
    meta.functions.length <= empty.functions.length ||
    !sameMeaning(closing, empty.functions.at(-1)) ||
    !sameMeaning(meta.main, empty.main)
  ) {
    return { problem: 'it holds no complete function definition' };
  }
  return {
    fragment: program({
      functions: meta.functions.slice(0, -1),
      comments: meta.comments,
    }),
  };
}

// The lines before the start marker of the same program without its
// statements.
function emptyLines(shape, to, emit) {
  const lines = sourceLines(
    emit({ ...shape, main: block([comment(startMarker)]) }, to)
  );
  return lines.slice(0, markerLine(lines, startMarker));
}

function statementBody(parts, helpers, to, result) {
  if (result) {
    const header = `${to === 'fortran' ? '!' : '%'} result(${result})`;
    if (to === 'fortran' && helpers.length) {
      return `${[header, ...parts, 'contains', ...helpers].join('\n')}\n`;
    }
    helpers.unshift(header);
  }
  return `${[...helpers, ...parts].join('\n')}\n`;
}

// These imports distinguish library operations from user functions when
// reading the fragment on its own.
function fragmentImports(lines, target) {
  if (target === 'rust') {
    return lines.filter(
      (line) =>
        line === 'mod common_library;' ||
        line.startsWith('use common_library::{')
    );
  }
  if (target === 'python') {
    return lines.filter((line) =>
      line.startsWith('from common_library import ')
    );
  }
  if (['javascript', 'typescript'].includes(target)) {
    return lines.filter(
      (line) =>
        (line.startsWith('import { ') &&
          line.includes(" from './common-library.")) ||
        line === "var utCommon = require('./common-library.cjs');"
    );
  }
  return [];
}

// The selection can omit the enclosing declaration that normally escapes
// a keyword. Leave references to the Python builtin print unchanged.
function escapePythonName(item) {
  if (item.kind !== 'Name' || item.name === 'print') {
    return item;
  }
  const name = avoidReserved(item.name, 'python');
  return name === item.name ? item : { ...item, name };
}

// Python needs no main wrapper. Keep functions added by lowering
// (for example, truncating division and remainder) beside their calls.
function needsPythonHelpers(target, kind, program) {
  return (
    target === 'python' && kind === 'statements' && program.functions.length > 0
  );
}

// The adapted fragment written in the target, between marker comments.
function writeBetweenMarkers(program, kind, to, emit) {
  const target = languageSyntax(to).id;
  const adapted =
    target === 'python' ? rewrite(program, escapePythonName) : program;
  if (needsPythonHelpers(target, kind, adapted)) {
    return emit({ ...adapted, statementFragment: true }, to);
  }
  const fragmentResult =
    kind === 'statements' ? resultBinding(adapted, to) : undefined;
  const comments = (adapted.comments ?? []).map(comment);
  const shape =
    kind === 'statements'
      ? {
          ...adapted,
          comments: [],
          mainComments: [],
          statementFragment: true,
          fragmentResult,
          functions: [],
          main: block([
            comment(startMarker),
            ...comments,
            ...adapted.main.statements,
            comment(endMarker),
          ]),
        }
      : kind === 'definitions'
        ? {
            ...adapted,
            comments: [startMarker, ...(adapted.comments ?? [])],
            mainComments: [],
            main: block(),
            functions: [...adapted.functions, closingFunction([endMarker])],
          }
        : {
            ...adapted,
            comments: [],
            mainComments: [],
            main: block(),
            functions: [
              ...adapted.functions.map((item, index) =>
                index === 0
                  ? {
                      ...item,
                      comments: [
                        startMarker,
                        ...(adapted.comments ?? []),
                        ...(item.comments ?? []),
                      ],
                    }
                  : item
              ),
              closingFunction([endMarker]),
            ],
          };
  const source = emit(shape, to);
  const lines = sourceLines(source);
  const start = markerLine(lines, startMarker);
  const end = markerLine(lines, endMarker);
  if (start < 0 || end < start) {
    throw new Error(`${to} cannot write ${kind} on their own`);
  }
  const inner = lines.slice(start + 1, end);
  if (kind === 'definitions') {
    return `${dedent(inner).join('\n')}\n`;
  }
  const helpers = textHelpersForFragment(source, to);
  helpers.unshift(...fragmentImports(lines.slice(0, start), target));
  if (kind === 'statements') {
    // Python and Rust declare names inline. A helper parameter matching a local
    // is not a separate declaration to copy into the fragment.
    const declarations = [
      'javascript',
      'typescript',
      'matlab',
      'python',
      'rust',
    ].includes(target)
      ? []
      : declarationLines(lines.slice(0, start), emptyLines(shape, to, emit), [
          ...declaredVariables(adapted.main).keys(),
        ]);
    const parts = declarations.length
      ? [...dedent(declarations), '', ...dedent(inner)]
      : dedent(inner);
    return statementBody(parts, helpers, to, fragmentResult);
  }
  // Languages that read from top to bottom announce a function called
  // before its definition; the announcements belong to the fragment.
  const announced = laterCalls(adapted.functions).map((item) => item.name);
  const announcements = lines
    .slice(0, start)
    .filter((line) =>
      announced.some((identifier) => holdsName(line, identifier))
    );
  const parts = announcements.length
    ? [...dedent(announcements), '', ...dedent(inner)]
    : dedent(inner);
  return `${[...helpers, ...parts].join('\n')}\n`;
}

function textHelpersForFragment(source, to) {
  const syntax = languageSyntax(to);
  const builder = textBuildingSource(source, syntax);
  const { definitions } = runtimeOperationSource(source, syntax, [
    '',
    ...builder.bindings,
  ]);
  if (!definitions.length) {
    return [];
  }
  const limit = source.indexOf(startMarker);
  const helpers = [...builder.definitions, ...definitions]
    .filter(
      ([start]) =>
        start < limit || (to === 'fortran' && start > source.indexOf(endMarker))
    )
    .flatMap(([start, end]) => [
      ...dedent(sourceLines(source.slice(start, end))),
      '',
    ]);
  if (builder.definitions.length) {
    const headers = sourceLines(
      source.slice(0, builder.definitions[0][0])
    ).filter((line) =>
      /^#(?:include|import) <(?:stdarg|stdint|stdio|stdlib|limits)\.h>$/u.test(
        line
      )
    );
    helpers.unshift(...headers, '');
  }
  return helpers;
}

function readDirect(source, from, count, failures, toMeta, understand) {
  if (from === 'agda') {
    const parts = readAgdaFragment(source);
    if (parts) {
      const meta = understand(
        node('SourceProgram', { language: from, items: parts })
      );
      return {
        kind: programKind(meta),
        program: retainLayout(meta, source, from),
      };
    }
  }
  if (from === 'fortran' || from === 'matlab') {
    const body = readResultBody(source, from, toMeta);
    if (body) {
      return body;
    }
  }
  try {
    const meta = toMeta(source, from);
    if (from === 'rattle' && standaloneMacros(meta)) {
      return undefined;
    }
    const kind = programKind(meta);
    if (kind) {
      return { kind, program: meta };
    }
    failures.push({ message: 'it holds no statement or function', line: 0 });
  } catch (error) {
    failures.push(fragmentLine(error, ownOrigins(source), count));
  }
  return from === 'sql' ? sqlFragment(source) : undefined;
}

export function createFragmentTranslator({
  toMeta,
  understand,
  adapt,
  write,
  emit,
  requireSupport,
}) {
  const emptyWrappers = new Map();
  function emptyWrapper(from, kind) {
    const key = `${from} ${kind}`;
    if (!emptyWrappers.has(key)) {
      emptyWrappers.set(key, toMeta(wrap('', from, kind).text, from));
    }
    return emptyWrappers.get(key);
  }

  // Read a fragment into { kind, program }: the source as a whole program
  // first, then as function definitions, then as statements.
  function parseFragment(source, from) {
    if (!source.trim()) {
      throw new Error('The fragment is empty');
    }
    if (
      isNaturalLanguage(from) ||
      lookupDialect(from) ||
      machineTargetIds.includes(from)
    ) {
      // Words are read sentence by sentence and need no wrapper; machine
      // code is read as whole programs only.
      const meta = toMeta(source, from);
      const kind = machineTargetIds.includes(from)
        ? 'program'
        : programKind(meta);
      if (!kind) {
        throw new Error('The fragment holds no statement or function');
      }
      return { kind, program: meta };
    }
    languageSyntax(from);
    const count = sourceLines(source).findLastIndex((line) => line.trim()) + 1;
    const failures = [];
    const direct = readDirect(
      source,
      from,
      count,
      failures,
      toMeta,
      understand
    );
    if (direct) {
      return direct;
    }
    // Statements with their declarations above them (Pascal's var block)
    // are read last; plain statements are the most general reading, so
    // their failure comes last.
    let statementsFailure;
    for (const kind of ['functions', 'statements', 'declarations']) {
      const wrapped = wrap(source, from, kind);
      if (!wrapped) {
        continue;
      }
      let failure;
      try {
        const result = unwrap(
          toMeta(wrapped.text, from),
          emptyWrapper(from, kind),
          kind
        );
        if (result.fragment) {
          return {
            kind: kind === 'functions' ? kind : 'statements',
            program: retainLayout(
              remapOrigins(result.fragment, source, wrapped.origins),
              source,
              from
            ),
          };
        }
        failure = { message: result.problem, line: 0 };
      } catch (error) {
        failure = fragmentLine(error, wrapped.origins, count);
      }
      if (kind === 'statements') {
        statementsFailure = failure;
      } else {
        failures.push(failure);
      }
    }
    failures.push(statementsFailure);
    // The reading that went furthest into the fragment explains best what
    // is missing; on a tie the last reading (statements) is the most
    // general one.
    const furthest = failures.reduce((best, failure) =>
      failure.line >= best.line ? failure : best
    );
    throw notComplete(furthest.message);
  }

  // Translate a fragment into the same kind of fragment in the target.
  function translateFragment(source, from, to, options = {}) {
    const { kind, program: meta } = parseFragment(source, from);
    return writeFragment(meta, to, { ...options, from }, kind);
  }

  function writeFragment(meta, to, options, kind = programKind(meta)) {
    const { from } = options;
    const adapted = adapt(fragmentInput(kind, meta, to), to, options);
    if (!kind || kind === 'program' || isNaturalLanguage(to)) {
      return write(adapted, to, from, options);
    }
    const action = to === 'agda' ? agdaFragment(adapted) : undefined;
    if (action !== undefined) {
      return action;
    }
    if (['statements', 'functions'].includes(kind) && to === 'sql') {
      const Emitter = emitterFor('sql');
      const scalar = writeSqlScalar(
        new Emitter(languageSyntax('sql')),
        adapted,
        from
      );
      if (scalar !== undefined) {
        return `${scalar}\n`;
      }
    }
    if (kind === 'statements' && to === 'elixir') {
      const scoped = elixirReturnScope(adapted);
      if (scoped) {
        requireSupport(scoped, to, from);
        return writeBetweenMarkers(scoped, 'functions', to, emit);
      }
    }
    requireSupport(adapted, to, from);
    if (machineTargetIds.includes(to)) {
      throw new Error(
        `Machine targets hold whole programs only, not ${kind} on their own (${to})`
      );
    }
    return writeBetweenMarkers(adapted, kind, to, emit);
  }

  // Comments that stand on their own as statements of the target (notes in
  // a natural language). Partial translation marks what it cannot
  // translate with them. The texts are kept as written (literal mode).
  function writeNotes(texts, to, source) {
    const meta = program({
      statements: texts.map((text, index) =>
        // A comment must not close a block comment early.
        withOrigin(
          comment(text.replaceAll('*/', '* /')),
          source === undefined
            ? undefined
            : { source, lines: [Math.max(0, index - 1)] }
        )
      ),
    });
    const adapted = adapt(meta, to, { from: to, mode: 'literal' });
    if (isNaturalLanguage(to) || machineTargetIds.includes(to)) {
      return write(adapted, to);
    }
    return writeBetweenMarkers(adapted, 'statements', to, emit);
  }

  return { parseFragment, translateFragment, writeFragment, writeNotes };
}

import {
  referenceFragment,
  writeReferenceFragment,
} from './pointer-aliases.js';
// The C and C++ object models share pointer expressions, declarators and
// control flow. Keep project-defined types and member names separate from
// the language constructs that require a C++ spelling.
import { node } from '../meta/tree.js';
import { librarySpellings, termsUnder } from '../meta/ontology.js';
import { concreteSyntax } from '../translation/concrete-syntax.js';
import { sourceLocator, withOrigin } from '../translation/source-origins.js';
import { tokenize } from './lexer.js';

let calls;
function library() {
  calls ??= new Map(
    termsUnder('c-string-operation').flatMap((op) =>
      librarySpellings(op, 'native-call', 'c').map((name) => [name, op])
    )
  );
  return calls;
}
const groups = new Map([
  ['(', ['CGroup', ')']],
  ['[', ['CIndex', ']']],
  ['{', ['CBlock', '}']],
]);
const symbols = new Map([
  ['->', 'CIndirectMember'],
  ['?', 'CConditional'],
  ['++', 'CIncrement'],
  ['--', 'CDecrement'],
  ['*', 'CIndirection'],
  ['**', 'CIndirection'],
  ['&', 'CAddress'],
]);
const words = new Map([
  ['struct', 'CRecordTag'],
  ['NULL', 'CNullPointer'],
  ['size_t', 'CSizeType'],
  ['_Bool', 'CBooleanType'],
  ['if', 'CBranch'],
  ['for', 'CIteration'],
  ['return', 'CResult'],
  ['continue', 'CContinue'],
]);

function atom(token, previous, next, spelling) {
  if (token.type === 'text') {
    return node(token.quote === "'" ? 'CCharacter' : 'CString', { spelling });
  }
  if (token.type === 'name') {
    if (previous === '->' || previous === '.') {
      return node('CField', { spelling });
    }
    if (library().has(spelling) && next === '(') {
      return node('CStringOperation', { operation: library().get(spelling) });
    }
    return node(
      words.get(spelling) ?? (next === '(' ? 'CCallee' : 'CIdentifier'),
      { spelling }
    );
  }
  return node(
    symbols.get(spelling) ??
      (token.type === 'number' ? 'CNumber' : 'CPunctuation'),
    { spelling }
  );
}

// Standard headers may accompany a self-contained pointer routine. Keep
// directives in the syntax tree and leave other preprocessing to the C reader.
const headersByLanguage = [
  ['string.h', 'cstring'],
  ['stddef.h', 'cstddef'],
  ['stdbool.h', 'stdbool.h'],
];
function headerName(spelling, cpp) {
  const name = /^#\s*include\s*<([^>]+)>\s*$/u.exec(spelling)?.[1];
  return headersByLanguage.find((pair) => pair.includes(name))?.[cpp ? 1 : 0];
}

// Read the C++ spellings into the same nodes as their C counterparts.
// The concrete tokens and the complete source span stay intact.
function cppNode(bytes, i, spelling) {
  const at = (...values) => values.every((v, n) => bytes[i + n]?.value === v);
  let entry;
  let count = 0;
  if (spelling === 'std' && at('::')) {
    const member = bytes[i + 1]?.value;
    if (
      member === 'size_t' ||
      (library().has(member) && bytes[i + 2]?.value === '(')
    ) {
      entry = atom(bytes[i + 1], undefined, bytes[i + 2]?.value, member);
      count = 2;
    }
  } else if (
    spelling === 'static_cast' &&
    at('<', 'std', '::', 'size_t', '>', '(')
  ) {
    entry = node('CGroup', {
      parts: [node('CSizeType', { before: '', spelling: 'size_t' })],
      tail: '',
    });
    count = 5;
  } else if (spelling === 'nullptr') {
    entry = node('CNullPointer', { spelling: 'NULL' });
  }
  return { entry, count };
}

function nativeSyntax(source, tokens, cpp) {
  const locate = sourceLocator(source);
  const bytes = tokens.filter((t) => t.rawSpan);
  let position = 0;
  let i = 0;
  function group(close, depth) {
    if (depth > 128) {
      throw new Error('C pointer expression nesting limit');
    }
    const parts = [];
    while (i < bytes.length) {
      const token = bytes[i++];
      const [start, end] = token.rawSpan;
      const spelling = source.slice(start, end);
      const before = source.slice(position, start);
      position = end;
      if (spelling === close) {
        return { parts, tail: before };
      }
      if ([')', ']', '}'].includes(spelling)) {
        throw new Error('Unmatched C delimiter');
      }
      if (cpp && token.type === 'name') {
        const { entry, count } = cppNode(bytes, i, spelling);
        if (entry) {
          i += count;
          position = bytes[i - 1].rawSpan[1];
          parts.push(withOrigin({ ...entry, before }, locate(start, position)));
          continue;
        }
      }
      if (
        cpp &&
        [
          '::',
          'static_cast',
          'class',
          'namespace',
          'template',
          'new',
          'delete',
        ].includes(spelling)
      ) {
        throw new Error('Unsupported C++ pointer construct');
      }
      const pair = groups.get(spelling);
      const entry = pair
        ? node(pair[0], group(pair[1], depth + 1))
        : atom(token, bytes[i - 2]?.value, bytes[i]?.value, spelling);
      parts.push(withOrigin({ ...entry, before }, locate(start, position)));
    }
    if (close) {
      throw new Error('Unclosed C delimiter');
    }
    return { parts, tail: source.slice(position) };
  }
  return withOrigin(
    node('CTranslationUnit', group(undefined, 0)),
    locate(0, source.length)
  );
}

// A fallback for shared C-family syntax outside the scalar grammar.
export function readPointerUnit(source, syntax) {
  const cpp = syntax.id === 'cpp';
  if (!cpp && syntax.id !== 'c') {
    return undefined;
  }
  const tokens = tokenize(source, { ...syntax, quotes: ['"', "'"] });
  if (cpp) {
    const ref = referenceFragment(tokens);
    if (ref) {
      return node('SourceProgram', {
        language: syntax.id,
        items: [ref],
        syntax: concreteSyntax(source, syntax.id, tokens),
      });
    }
    if (!tokens.some((t) => t.type === 'symbol' && t.value === '->')) {
      return undefined;
    }
  }
  if (tokens.some((t) => t.type === 'directive' && !headerName(t.value, cpp))) {
    return undefined;
  }
  if (
    !tokens.some(
      (t) =>
        (t.type === 'symbol' && ['->', '**', '?'].includes(t.value)) ||
        (t.type === 'name' &&
          ['struct', ...library().keys()].includes(t.value)) ||
        t.quote === "'"
    ) &&
    !/^\s*(?:\*+\s*\w+|continue\s*;\s*$)/u.test(source)
  ) {
    return undefined;
  }
  const unit = nativeSyntax(source, tokens, cpp);
  return node('SourceProgram', {
    language: syntax.id,
    items: [unit],
    syntax: concreteSyntax(source, syntax.id, tokens),
  });
}

const pairs = new Map(
  [...groups].map(([open, [kind, close]]) => [kind, [open, close]])
);
function compose(entry, cpp, headers) {
  if (entry.parts) {
    const [open, close] = pairs.get(entry.kind) ?? ['', ''];
    return open + sequence(entry.parts, cpp, headers) + entry.tail + close;
  }
  if (entry.kind === 'CPunctuation' && entry.spelling.startsWith('#')) {
    const name = headerName(entry.spelling, cpp);
    if (name) {
      return `#include <${name}>`;
    }
  }
  if (entry.kind === 'CStringOperation') {
    headers.add('cstring');
    const [name] = librarySpellings(
      entry.operation,
      'native-call',
      cpp ? 'cpp' : 'c'
    );
    if (!name) {
      throw new Error(`Unknown C library operation ${entry.operation}`);
    }
    return name;
  }
  if (cpp && entry.kind === 'CSizeType') {
    headers.add('cstddef');
    return 'std::size_t';
  }
  return cpp
    ? ({ CNullPointer: 'nullptr', CBooleanType: 'bool' }[entry.kind] ??
        entry.spelling)
    : entry.spelling;
}

function sequence(parts, cpp, headers) {
  let result = '';
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i];
    const next = parts[i + 1];
    if (
      cpp &&
      item.kind === 'CGroup' &&
      item.parts.length === 1 &&
      item.parts[0].kind === 'CSizeType' &&
      next?.kind === 'CGroup'
    ) {
      result += `${item.before}static_cast<${compose(item.parts[0], cpp, headers)}>`;
    } else {
      result += item.before + compose(item, cpp, headers);
    }
  }
  return result;
}

export function writePointerUnit(program, target) {
  const unit = program.main.statements[0];
  if (unit?.kind === 'ReferenceFragment') {
    return writeReferenceFragment(unit, target);
  }
  if (unit?.kind !== 'CTranslationUnit') {
    return undefined;
  }
  if (!['cpp', 'c'].includes(target)) {
    throw new Error(`${target} cannot spell native pointer expressions`);
  }
  const headers = new Set();
  const body = compose(unit, target === 'cpp', headers);
  for (const part of unit.parts) {
    if (part.kind === 'CPunctuation') {
      headers.delete(headerName(part.spelling, true));
    }
  }
  const includes =
    target === 'cpp' && unit.parts.some((p) => p.kind === 'CBlock')
      ? [...headers]
          .sort()
          .map((h) => `#include <${h}>\n`)
          .join('')
      : '';
  return includes + body + (body.endsWith('\n') ? '' : '\n');
}

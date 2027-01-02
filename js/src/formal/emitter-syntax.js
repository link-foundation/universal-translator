import { objectiveCRuntimeHeader } from './dialects/objc.js';
import { comparisons, gmlPrecedence, gmlPrecedenceStep } from './numbers.js';

const precedence = {
  or: 1,
  and: 2,
  equal: 3,
  notEqual: 3,
  less: 4,
  lessOrEqual: 4,
  greater: 4,
  greaterOrEqual: 4,
  stream: 4.5,
  rightShift: 4.5,
  bitOr: 4.125,
  bitXor: 4.25,
  bitAnd: 4.375,
  bitShiftLeft: 4.5,
  bitShiftRight: 4.5,
  add: 5,
  subtract: 5,
  multiply: 6,
  divide: 6,
  floorDivide: 6,
  realDivide: 6,
  remainder: 6,
  modulo: 6,
};

function binaryPrecedence(syntax, operator) {
  const level = syntax.id === 'gml' ? gmlPrecedence(operator) : undefined;
  return level === undefined
    ? [precedence[operator], 1]
    : [level, gmlPrecedenceStep];
}

function operatorSpelling(syntax, operator) {
  if (['stream', 'rightShift'].includes(operator) && syntax.id !== 'cpp') {
    throw new Error(
      `C++ shift or stream operator requires a mapping for ${syntax.id}`
    );
  }
  return (
    syntax.operators[operator === 'modulo' ? 'remainder' : operator] ??
    symbols[operator]
  );
}

// Grouping an invalid comparison chain changes Rattle's diagnostic.
export function leftOperandLevel(syntax, expr, level) {
  return syntax.id === 'rattle' && expr.rattleChain
    ? level
    : comparisonParent(expr.operator, expr.left, level);
}

function comparisonParent(operator, part, level) {
  // Nested boolean comparisons need explicit grouping: some grammars chain
  // them, others reject adjacent operators or warn at strict compiler levels.
  return comparisons.has(operator) &&
    part.kind === 'Binary' &&
    comparisons.has(part.operator)
    ? 9
    : level;
}
const symbols = {
  stream: '<<',
  rightShift: '>>',
  bitOr: '|',
  bitXor: '^',
  bitAnd: '&',
  bitShiftLeft: '<<',
  bitShiftRight: '>>',
  add: '+',
  subtract: '-',
  multiply: '*',
  divide: '/',
  floorDivide: '/',
  realDivide: '/',
  remainder: '%',
  modulo: '%',
  less: '<',
  lessOrEqual: '<=',
  greater: '>',
  greaterOrEqual: '>=',
  equal: '==',
  notEqual: '!=',
};
const conditionParentheses = new Set([
  'c',
  'cpp',
  'csharp',
  'java',
  'javascript',
  'typescript',
  'kotlin',
  'php',
  'perl',
  'dart',
  'scala',
  'r',
  'groovy',
  'd',
]);
const withoutTerminator = new Set([
  'python',
  'nim',
  'ruby',
  'lua',
  'go',
  'kotlin',
  'swift',
  'scala',
  'julia',
  'r',
  'groovy',
]);
const blockCommentLanguages = new Set(['c', 'csharp']);

// The lines of a comment in a language: a block comment where the language
// prefers one (or has no line comment), otherwise one line comment per line.
// The import lines a used feature needs, before and after the common
// library imports.
const importsBeforeLibrary = [
  ['System.Linq', 'using System.Linq;'],
  ['inspect', 'import inspect'],
  ['sys', 'import sys'],
  ['typing', 'from typing import Annotated'],
  ['strformat', 'import std/strformat'],
  ['std/math', 'import std/math'],
  ['dart:math', "import 'dart:math';"],
  ['std.conv', 'import std.conv;'],
  ['std.math', 'import std.math;'],
  ['dart:io', "import 'dart:io';"],
  ['utf8-strings', '{$codepage utf8}'],
];
const importsAfterLibrary = [
  ['common_library.h', '#include "common_library.h"'],
  ['Darwin', 'import Darwin'],
  ['Foundation', 'import Foundation'],
  ['objc', objectiveCRuntimeHeader],
  ['stdbool', '#include <stdbool.h>'],
  ['stdio', '#include <stdio.h>'],
  ['math.h', '#include <math.h>'],
  ['stdlib.h', '#include <stdlib.h>'],
  ['string.h', '#include <string.h>'],
  ['iostream', '#include <iostream>'],
  ['charconv', '#include <charconv>'],
  ['cmath', '#include <cmath>'],
  ['string', '#include <string>'],
  ['functional', '#include <functional>'],
  ['fmt', 'import "fmt"'],
  ['math', 'import "math"'],
  ['strconv', 'import "strconv"'],
  ['math/rand', 'import "math/rand"'],
  ['os', 'import "os"'],
];

function preferBlock(syntax, lines) {
  return lines.length > 1 || syntax.id === 'rattle';
}

// A nested Rattle comment is safe to enclose only when each delimiter
// balances inside the existing comment body.
function balancedComment(text) {
  let depth = 0;
  for (const [marker] of text.matchAll(/\/\*|\*\//gu)) {
    depth += marker === '/*' ? 1 : -1;
    if (depth < 0) {
      return false;
    }
  }
  return depth === 0;
}

export function commentLines(syntax, id, text, { block: preferred } = {}) {
  const [open, close] = syntax.blockComment ?? [];
  // A PHP line comment ends at ?>. Use a block, escaping a foreign block
  // terminator when necessary, as failure-note comments already do.
  const phpClosingTag = id === 'php' && text.includes('?>');
  if (phpClosingTag) {
    text = text.replaceAll('*/', '* /');
  }
  const lines = text.split('\n');
  const block =
    open &&
    safeComment(syntax, text, close) &&
    (blockCommentLanguages.has(id) ||
      phpClosingTag ||
      (preferred && preferBlock(syntax, lines)) ||
      syntax.lineComment === open ||
      (lines.length > 1 && !syntax.lineComment));
  if (block) {
    const body = [...lines];
    body[0] = `${open}${body[0] ? ` ${body[0]}` : ''}`;
    body[body.length - 1] += ` ${close}`;
    return body;
  }
  return lines.map((line) =>
    line ? `${syntax.lineComment} ${line}` : syntax.lineComment
  );
}

export {
  precedence,
  binaryPrecedence,
  operatorSpelling,
  comparisonParent,
  symbols,
  conditionParentheses,
  withoutTerminator,
  importsBeforeLibrary,
  importsAfterLibrary,
};

export function joinJavaText(emitter, parts) {
  const values = parts.map((part) =>
    part.kind === 'Text'
      ? emitter.quote(part.value)
      : emitter.expression(part, 6)
  );
  if (parts[0]?.kind !== 'Text') {
    values.unshift('""');
  }
  return values.join(' + ');
}

// Languages that embed expressions in a double-quoted literal between two
// delimiters, with the prefix that marks such a literal.
const dollarBraces = { open: '${', close: '}' };
export const embeddings = {
  python: { prefix: 'f', open: '{', close: '}', format: 'braces' },
  csharp: { prefix: '$', open: '{', close: '}', format: 'braces' },
  ruby: { open: '#{', close: '}' },
  kotlin: dollarBraces,
  dart: dollarBraces,
  groovy: dollarBraces,
  scala: { ...dollarBraces, prefix: 's', format: 'dollar' },
  julia: { open: '$(', close: ')' },
  swift: { open: '\\(', close: ')' },
  nim: { prefix: 'fmt', open: '{', close: '}', format: 'braces' },
};

function safeComment(syntax, text, close) {
  return syntax.id === 'rattle' ? balancedComment(text) : !text.includes(close);
}

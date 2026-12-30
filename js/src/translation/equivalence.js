import { writeTyped } from '../translator/forms.js';
import { boundedGrowth } from '../formal/c-array-growth.js';
import { lowerNamedActions } from '../meta/named-actions.js';
import { lowerLocalRecords } from '../formal/record-scalars.js';
import { lowerCEntry } from '../formal/c-entry.js';
import { lowerCppProgram } from '../formal/cpp-library.js';
import {
  lexicalReadBack,
  lowerBranchLocals,
} from '../formal/function-scope.js';
import { planLookup, liftLookup } from '../meta/sqlite-lookup.js';
import { normalizeReduction } from '../meta/real-reductions.js';
import { raiseTruthFunctions } from '../meta/truth.js';
import { machineTargetIds } from '../formal/machine-targets.js';
// Whether a translation does what its source does, as far as the meta
// language can tell: both texts are read into meta programs, and the two
// must be the same when the parts without an effect on a run are left out.
// Those parts are comments, imports, blank lines, declared types and
// whether a variable may change. Two programs with the same meta program
// run the same statements on the same values in the same order, so this is
// a proof of the same effect for the narrow set of programs the meta
// language reads; anything the meta language does not model (overflow,
// float formatting, library behaviour) stays outside it.

import { formatMeta } from '../meta/notation.js';
import { isLiteralEmptyArray } from '../meta/tree.js';
import { lowerSqlOutput } from '../meta/sql-values.js';
import {
  normalizeMachineIntegerZero,
  normalizeSourceIntegerZero,
} from '../meta/integer-arithmetic.js';
import { splitVersion } from '../formal/versions.js';
import { normalizeSqliteRecurrence } from '../meta/sql-recurrence.js';
import {
  lowerConditionalRestarts,
  usesConditionalRestart,
} from '../meta/loop-control.js';

// Fields that do not change what a program does.
const WITHOUT_EFFECT = new Set([
  'blankAfter',
  'comments',
  'imports',
  'mainComments',
  'mutable',
  'returnType',
  // Rust casts have already consumed the character type. Keep the scalar value.
  'rustCharacter',
  'sourceMember',
  'type',
  'unresolvedMember',
]);

// Statements that do not change what a program does.
const LAYOUT = new Set(['Blank', 'Comment']);

const isLayout = (value) =>
  Boolean(value) && typeof value === 'object' && LAYOUT.has(value.kind);

// Machine branches encode literal Boolean guards as a test against zero.
function booleanGuard(condition) {
  if (
    condition.kind === 'Binary' &&
    ['equal', 'notEqual'].includes(condition.operator) &&
    condition.left.kind === 'Number' &&
    [0, 1].includes(condition.left.value) &&
    condition.right.kind === 'Number' &&
    condition.right.value === 0
  ) {
    return {
      kind: 'Boolean',
      value: (condition.left.value === 0) === (condition.operator === 'equal'),
    };
  }
  return condition;
}

// A branch ladder can read back a || b || c as a || (b || c).
// Keep operand order and each short-circuit boundary between unlike operators.
function logicalEffect(root) {
  const { operator } = root;
  const stack = [root];
  let chain;
  while (stack.length) {
    const next = stack.pop();
    if (next.kind === 'Binary' && next.operator === operator) {
      stack.push(next.right, next.left);
    } else {
      const operand = effectOf(next);
      chain = chain
        ? { kind: 'Binary', operator, left: chain, right: operand }
        : operand;
    }
  }
  return chain;
}

// The meta program without the parts that have no effect.
export function effectOf(value) {
  if (Array.isArray(value)) {
    return value.filter((item) => !isLayout(item)).map(effectOf);
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  if (value.kind === 'Binary' && ['and', 'or'].includes(value.operator)) {
    return logicalEffect(value);
  }
  if (
    value.kind === 'NewArray' &&
    isLiteralEmptyArray(value.length, value.fill)
  ) {
    return { kind: 'ArrayLiteral', elements: [] };
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([field]) => !WITHOUT_EFFECT.has(field))
      .map(([field, child]) => [
        field,
        effectOf(
          ['While', 'If'].includes(value.kind) && field === 'condition'
            ? booleanGuard(child)
            : child
        ),
      ])
  );
}

const MAX_DIFFERENCES = 5;

// The lines where two formatted meta programs differ, 1-based and without
// their indentation, at most MAX_DIFFERENCES of them.
function differencesOf(sourceLines, targetLines) {
  const differences = [];
  const length = Math.max(sourceLines.length, targetLines.length);
  for (let index = 0; index < length; index++) {
    if (differences.length === MAX_DIFFERENCES) {
      break;
    }
    if (sourceLines[index] !== targetLines[index]) {
      differences.push({
        line: index + 1,
        source: (sourceLines[index] ?? '').trim(),
        target: (targetLines[index] ?? '').trim(),
      });
    }
  }
  return differences;
}

const linesOf = (program) =>
  formatMeta(effectOf(program)).trimEnd().split('\n');

function normalizeIntegerPredicates(program, target) {
  if (
    program.functions?.length &&
    (machineTargetIds.includes(target) || ['bash', 'perl'].includes(target))
  ) {
    return raiseTruthFunctions(program, { zeroOnly: true });
  }
  return program;
}

function readBinary(translator, source, from, to, options, target) {
  const wasm = from === 'wasm';
  const program = normalizeMachineIntegerZero(
    wasm ? translator.toMetaWasm(source) : translator.toMetaJvmClass(source),
    splitVersion(to).id
  );
  target ??= translator[writeTyped]
    ? translator[writeTyped](program, wasm ? 'wat' : 'jvm', to, options)
    : wasm
      ? translator.translateWasm(source, to, options)
      : translator.translateJvmClass(source, to, options);
  return { target, program };
}

function readPrograms(
  translator,
  { source, from, to, translation, options = {} }
) {
  let target = translation;
  if (from === 'wasm' || from === 'jvm-class') {
    return readBinary(translator, source, from, to, options, target);
  }
  let program;
  if (
    (from === 'wat' || from === 'jvm') &&
    from !== to &&
    translator[writeTyped]
  ) {
    program = translator.toMeta(source, from);
    target ??= translator[writeTyped](program, from, to, options);
  } else {
    target ??= translator.translate(source, from, to, options);
    program = translator.toMeta(source, from);
  }
  return {
    target,
    program: normalizeSourceIntegerZero(
      program,
      splitVersion(from).id,
      splitVersion(to).id
    ),
  };
}

// Compares a source with a translation of it, written by the translator
// when none is given (a hand-written one is checked the same way).
// { equivalent, translation, metaLines, differences: [{ line, source, target }] }
export function checkEquivalence(translator, request) {
  const { from, to } = request;
  const { target, program: original } = readPrograms(translator, request);
  let program = lowerLocalRecords(original, to);
  program = lowerNamedActions(program, splitVersion(to).id);
  program = lowerCppProgram(program, splitVersion(to).id);
  program = lowerCEntry(program, splitVersion(to).id);
  program = lowerBranchLocals(
    program,
    splitVersion(from).id,
    splitVersion(to).id
  );
  program = lexicalReadBack(program, to);
  if (splitVersion(to).id === 'sql') {
    program = boundedGrowth(program, false);
  }
  const lookup = splitVersion(to).id === 'sql' && planLookup(program);
  const lowered = lowerSqlOutput(
    lookup
      ? liftLookup(lookup)
      : normalizeReduction(program, splitVersion(to).id),
    splitVersion(to).id
  );
  const normalize =
    usesConditionalRestart(splitVersion(from).id) ||
    usesConditionalRestart(splitVersion(to).id)
      ? lowerConditionalRestarts
      : (meta) => meta;
  const sourceLines = linesOf(
    normalize(
      splitVersion(to).id === 'sql'
        ? normalizeSqliteRecurrence(lowered)
        : normalizeIntegerPredicates(lowered, splitVersion(to).id)
    )
  );
  const targetLines = linesOf(normalize(translator.toMeta(target, to)));
  const differences = differencesOf(sourceLines, targetLines);
  return {
    equivalent: differences.length === 0,
    translation: target,
    metaLines: sourceLines.length,
    differences,
  };
}
